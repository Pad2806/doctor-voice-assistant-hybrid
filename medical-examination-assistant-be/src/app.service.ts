import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return 'Welcome to Medical Examination Assistant API - Offline Mode';
  }
}
