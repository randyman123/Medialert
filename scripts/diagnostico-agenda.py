#!/usr/bin/env python3
"""Diagnóstico de la agenda demo en un backend de MediAlert (historias 06c y 06d).

Solo hace peticiones GET a rutas públicas (/medicos y /bloques-horarios):
no modifica datos. Revisa que cada médico tenga, en los 14 días desde mañana
(días de Chile), 12 horarios de 30 minutos por día con las horas de la plantilla
demo (hora de Chile): presencial de 09:00 a 15:00, con pausa de 12:00 a 14:00, y
telemedicina de 15:00 a 17:00. También que no haya instantes repetidos ni bloques
fuera de plantilla (por ejemplo, un juego corrido por zona horaria).

Uso:
    python3 -I scripts/diagnostico-agenda.py [URL_DEL_BACKEND]

Sale con código 0 si todo está bien y 1 si encuentra problemas.
"""

import json
import sys
import urllib.request
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

API_POR_DEFECTO = "https://medialert-backend-9p9j.onrender.com"
CHILE = ZoneInfo("America/Santiago")
DIAS_VENTANA = 14
DURACION = timedelta(minutes=30)

# Plantilla de la demo (src/seed/datos-demo.ts): hora de Chile y modalidad.
PLANTILLA = sorted(
    [(f"{h:02d}:{m:02d}", "PRESENCIAL") for h, m in
     [(9, 0), (9, 30), (10, 0), (10, 30), (11, 0), (11, 30), (14, 0), (14, 30)]]
    + [(f"{h:02d}:{m:02d}", "TELEMEDICINA") for h, m in
       [(15, 0), (15, 30), (16, 0), (16, 30)]]
)


def get(url):
    with urllib.request.urlopen(url, timeout=120) as respuesta:
        return json.load(respuesta)


def bloques_del_medico(api, medico_id, desde, hasta):
    datos, pagina = [], 1
    while True:
        r = get(
            f"{api}/bloques-horarios?medicoId={medico_id}"
            f"&desde={desde}&hasta={hasta}&limite=100&pagina={pagina}"
        )
        datos += r["datos"]
        if pagina >= r["meta"]["totalPaginas"]:
            return datos
        pagina += 1


def a_utc_iso(fecha_chile):
    return fecha_chile.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def main():
    api = (sys.argv[1] if len(sys.argv) > 1 else API_POR_DEFECTO).rstrip("/")
    hoy_chile = datetime.now(CHILE).date()
    dias = [hoy_chile + timedelta(days=1 + i) for i in range(DIAS_VENTANA)]
    inicio = datetime(dias[0].year, dias[0].month, dias[0].day, tzinfo=CHILE)
    ultimo = dias[-1] + timedelta(days=1)
    fin = datetime(ultimo.year, ultimo.month, ultimo.day, tzinfo=CHILE)

    print(f"Backend: {api}")
    print(f"Hoy en Chile: {hoy_chile}. Ventana: {dias[0]} a {dias[-1]} ({DIAS_VENTANA} días)")
    print(f"Consulta en UTC: {a_utc_iso(inicio)} a {a_utc_iso(fin)}\n")

    medicos = get(f"{api}/medicos")
    medicos = medicos.get("datos", medicos) if isinstance(medicos, dict) else medicos

    problemas = []
    for medico in sorted(medicos, key=lambda m: m["id"]):
        bloques = bloques_del_medico(api, medico["id"], a_utc_iso(inicio), a_utc_iso(fin))
        por_dia = defaultdict(list)
        mal_duracion = defaultdict(int)
        for b in bloques:
            instante = datetime.fromisoformat(b["inicio"].replace("Z", "+00:00"))
            local = instante.astimezone(CHILE)
            if datetime.fromisoformat(b["fin"].replace("Z", "+00:00")) - instante != DURACION:
                mal_duracion[local.date()] += 1
            por_dia[local.date()].append((local.strftime("%H:%M"), b["modalidad"], b["id"], b["inicio"]))

        # Los ids llegan como texto (bigint): se ordenan como números. Si son
        # todos seguidos, los creó una sola corrida (un solo juego).
        ids = sorted(int(b["id"]) for b in bloques)
        seguidos = bool(ids) and ids[-1] - ids[0] + 1 == len(ids)
        resumen_ids = (
            f"ids {ids[0]}–{ids[-1]} ({'un solo juego, seguidos' if seguidos else 'NO seguidos: revisar'})"
            if ids
            else "sin ids"
        )
        estados = defaultdict(int)
        for b in bloques:
            estados[b["estado"]] += 1
        print(f"Médico {medico['id']} · {medico['nombreCompleto']}: {len(bloques)} bloques, {resumen_ids}, {dict(estados)}")

        for dia in dias:
            del_dia = sorted(por_dia.get(dia, []))
            horas = [(h, mod) for h, mod, _, _ in del_dia]
            instantes = [inst for _, _, _, inst in del_dia]
            errores = []
            if len(del_dia) != 12:
                errores.append(f"{len(del_dia)} horarios (se esperaban 12)")
            if horas != PLANTILLA:
                fuera = sorted(set(horas) - set(PLANTILLA))
                faltan = sorted(set(PLANTILLA) - set(horas))
                if fuera:
                    errores.append(f"fuera de plantilla: {fuera}")
                if faltan:
                    errores.append(f"faltan: {faltan}")
            if len(set(instantes)) != len(instantes):
                errores.append("instantes repetidos")
            if mal_duracion[dia]:
                errores.append(f"{mal_duracion[dia]} horarios no duran 30 minutos")
            if del_dia and (del_dia[0][0] != "09:00" or del_dia[-1][0] != "16:30"):
                errores.append(f"el primero empieza a las {del_dia[0][0]} y el último a las {del_dia[-1][0]}")
            if errores:
                problemas.append(f"médico {medico['id']} · {dia}: " + "; ".join(errores))
                print(f"   ✗ {dia}: " + "; ".join(errores))
        dias_fuera = sorted(set(por_dia) - set(dias))
        if dias_fuera:
            problemas.append(f"médico {medico['id']}: bloques en días fuera de la ventana {dias_fuera}")

    print()
    if problemas:
        print(f"PROBLEMAS ({len(problemas)}):")
        for p in problemas:
            print(f" - {p}")
        return 1
    print(
        f"OK: los {len(medicos)} médicos tienen 12 horarios por día (hora de Chile): "
        "presencial de 09:00 a 15:00 y telemedicina de 15:00 a 17:00, "
        f"en los {DIAS_VENTANA} días desde mañana, sin repetidos ni horas fuera de plantilla."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
