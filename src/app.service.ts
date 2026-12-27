import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    const errorAPropositoParaVerCiEnRojo = 1;
    return 'Hello World!';
  }
}
