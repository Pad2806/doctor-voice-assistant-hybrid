/**
 * Queue Module
 * BullMQ integration for async audio processing
 */
import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AudioProcessor } from './audio.processor';
import { SttModule } from '../stt/stt.module';
import { AnalyzeModule } from '../analyze/analyze.module';
import { AuditService } from '../common/services/audit.service';

@Module({
    imports: [
        BullModule.registerQueue({
            name: 'audio-processing',
            defaultJobOptions: {
                attempts: 3,
                backoff: {
                    type: 'exponential',
                    delay: 1000,
                },
                removeOnComplete: 100,
                removeOnFail: 50,
            },
        }),
        SttModule,
        AnalyzeModule,
    ],
    providers: [AudioProcessor, AuditService],
    exports: [BullModule],
})
export class QueueModule { }

