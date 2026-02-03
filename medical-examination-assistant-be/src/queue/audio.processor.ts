/**
 * Audio Processor
 * Background worker that processes audio files from the queue
 * Pipeline: Transcribe (PhoWhisper) → Role Detection → Medical Fix → Analysis
 */
import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { SttService } from '../stt/stt.service';
import { AnalyzeService } from '../analyze/analyze.service';
import { AuditService } from '../common/services/audit.service';
import * as fs from 'fs';

interface AudioJobData {
    filePath: string;
    originalName: string;
}

interface JobResult {
    status: 'COMPLETED' | 'FAILED';
    stt?: any;
    analysis?: any;
    error?: string;
    disclaimer: string;
}

@Processor('audio-processing')
export class AudioProcessor extends WorkerHost {
    private readonly logger = new Logger(AudioProcessor.name);

    constructor(
        private readonly sttService: SttService,
        private readonly analyzeService: AnalyzeService,
        private readonly auditService: AuditService,
    ) {
        super();
    }

    async process(job: Job<AudioJobData>): Promise<JobResult> {
        const startTime = Date.now();
        const { filePath, originalName } = job.data;

        this.logger.log(`🎯 Processing job ${job.id}: ${originalName}`);

        try {
            // Step 1: Transcribe with PhoWhisper (25%)
            await job.updateProgress(10);
            this.logger.log('🎤 Step 1: Transcribing audio with PhoWhisper...');

            const sttResult = await this.sttService.processAudioFile(filePath);
            await job.updateProgress(40);

            if (!sttResult.success || !sttResult.raw_text) {
                throw new Error('Transcription failed or returned empty text');
            }

            this.logger.log(`📝 Transcription complete: ${sttResult.raw_text.substring(0, 100)}...`);

            // Step 2: Medical Analysis (50%)
            await job.updateProgress(50);
            this.logger.log('🔬 Step 2: Running medical analysis...');

            const analysisResult = await this.analyzeService.processTranscript(sttResult.raw_text);
            await job.updateProgress(90);

            // Step 3: Cleanup temp file
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                this.logger.log('🗑️ Cleaned up temp file');
            }

            await job.updateProgress(100);

            const durationMs = Date.now() - startTime;
            this.logger.log(`✅ Job ${job.id} completed in ${durationMs}ms`);

            // Audit log
            this.auditService.logJobComplete(job.id?.toString() || '', durationMs, true);

            return {
                status: 'COMPLETED',
                stt: sttResult,
                analysis: {
                    ...analysisResult,
                    confidence: 0.75,
                    disclaimer: 'Đây là gợi ý AI, bác sĩ cần xác nhận lâm sàng',
                    metadata: {
                        model_used: process.env.OLLAMA_MODEL || 'llama3',
                        processing_time_ms: durationMs,
                        transcript_length: sttResult.raw_text.length,
                    },
                },
                disclaimer: 'Đây là gợi ý AI, bác sĩ cần xác nhận lâm sàng',
            };

        } catch (error) {
            const durationMs = Date.now() - startTime;
            this.logger.error(`❌ Job ${job.id} failed: ${error}`);

            // Cleanup on error
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }

            // Audit log
            this.auditService.logJobComplete(
                job.id?.toString() || '',
                durationMs,
                false,
                String(error),
            );

            throw error;
        }
    }

    @OnWorkerEvent('completed')
    onCompleted(job: Job) {
        this.logger.log(`Job ${job.id} completed successfully`);
    }

    @OnWorkerEvent('failed')
    onFailed(job: Job, error: Error) {
        this.logger.error(`Job ${job.id} failed: ${error.message}`);
    }

    @OnWorkerEvent('progress')
    onProgress(job: Job, progress: number) {
        this.logger.debug(`Job ${job.id} progress: ${progress}%`);
    }
}
