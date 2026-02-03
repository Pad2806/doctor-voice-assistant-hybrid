/**
 * Voice Module
 * Handles voice upload and processing endpoints
 */
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { VoiceController } from './voice.controller';
import { AuditService } from '../common/services/audit.service';

@Module({
    imports: [
        BullModule.registerQueue({
            name: 'audio-processing',
        }),
    ],
    controllers: [VoiceController],
    providers: [AuditService],
})
export class VoiceModule { }

