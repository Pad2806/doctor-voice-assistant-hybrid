import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { DatabaseModule } from './database/database.module';
import { AnalyzeModule } from './analyze/analyze.module';
import { SttModule } from './stt/stt.module';
import { BookingModule } from './booking/booking.module';
import { SessionModule } from './session/session.module';
import { PatientModule } from './patient/patient.module';
import { MedicalRecordModule } from './medical-record/medical-record.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { ComparisonModule } from './comparison/comparison.module';
import { HisModule } from './his/his.module';
import { AdminModule } from './admin/admin.module';
import { VoiceModule } from './voice/voice.module';
import { QueueModule } from './queue/queue.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
      },
    }),
    DatabaseModule,
    AnalyzeModule,
    SttModule,
    BookingModule,
    SessionModule,
    PatientModule,
    MedicalRecordModule,
    DashboardModule,
    ComparisonModule,
    HisModule,
    AdminModule,
    VoiceModule,
    QueueModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule { }
