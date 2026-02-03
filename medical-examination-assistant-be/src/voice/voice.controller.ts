/**
 * Voice Controller
 * Handles audio upload and job status endpoints
 * Non-blocking API design - returns jobId immediately
 */
import {
    Controller,
    Post,
    Get,
    Param,
    UploadedFile,
    UseInterceptors,
    Req,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { diskStorage } from 'multer';
import type { Request } from 'express';
import { AuditService } from '../common/services/audit.service';
import * as path from 'path';

@Controller('voice')
export class VoiceController {
    private readonly logger = new Logger(VoiceController.name);

    constructor(
        @InjectQueue('audio-processing') private audioQueue: Queue,
        private readonly auditService: AuditService,
    ) { }

    /**
     * Upload audio file for processing
     * Returns jobId immediately (non-blocking)
     */
    @Post('upload')
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: './uploads',
                filename: (_, file, cb) => {
                    const uniqueName = `${Date.now()}_${Math.random().toString(36).substring(7)}${path.extname(file.originalname)}`;
                    cb(null, uniqueName);
                },
            }),
            limits: {
                fileSize: 100 * 1024 * 1024, // 100MB max
            },
            fileFilter: (_, file, cb) => {
                const allowedMimes = [
                    'audio/wav',
                    'audio/wave',
                    'audio/x-wav',
                    'audio/mpeg',
                    'audio/mp3',
                    'audio/webm',
                    'audio/ogg',
                    'application/octet-stream',
                ];
                if (allowedMimes.includes(file.mimetype)) {
                    cb(null, true);
                } else {
                    cb(new Error(`Invalid file type: ${file.mimetype}`), false);
                }
            },
        }),
    )
    async uploadAudio(
        @UploadedFile() file: Express.Multer.File,
        @Req() req: Request,
    ) {
        if (!file) {
            throw new HttpException('No audio file provided', HttpStatus.BAD_REQUEST);
        }

        const ip = req.ip || req.socket.remoteAddress || 'unknown';
        const userAgent = req.headers['user-agent'];

        // Audit log (no medical content)
        this.auditService.logUpload({
            ip,
            filename: file.originalname,
            fileSize: file.size,
            userAgent,
        });

        this.logger.log(`📤 Upload received: ${file.originalname} (${file.size} bytes) from ${ip}`);

        // Add job to queue
        const job = await this.audioQueue.add(
            'transcribe',
            {
                filePath: file.path,
                originalName: file.originalname,
            },
            {
                priority: 1,
            },
        );

        this.logger.log(`📋 Job created: ${job.id}`);

        return {
            success: true,
            jobId: job.id,
            message: 'Đang xử lý...',
            checkStatusUrl: `/api/voice/status/${job.id}`,
        };
    }

    /**
     * Get job status and result
     */
    @Get('status/:id')
    async getStatus(@Param('id') id: string) {
        const job = await this.audioQueue.getJob(id);

        if (!job) {
            return {
                status: 'NOT_FOUND',
                message: 'Job không tồn tại hoặc đã bị xóa',
            };
        }

        const state = await job.getState();
        const progress = job.progress;

        switch (state) {
            case 'completed':
                return {
                    status: 'COMPLETED',
                    progress: 100,
                    result: job.returnvalue,
                    disclaimer: 'Đây là gợi ý AI, bác sĩ cần xác nhận lâm sàng',
                };

            case 'failed':
                return {
                    status: 'FAILED',
                    progress: progress,
                    error: job.failedReason || 'Unknown error',
                };

            case 'active':
                return {
                    status: 'PROCESSING',
                    progress: progress,
                    message: this.getProgressMessage(Number(progress)),
                };

            case 'waiting':
            case 'delayed':
                return {
                    status: 'QUEUED',
                    progress: 0,
                    message: 'Đang chờ xử lý...',
                };

            default:
                return {
                    status: state.toUpperCase(),
                    progress: progress,
                };
        }
    }

    /**
     * Get progress message based on percentage
     */
    private getProgressMessage(progress: number): string {
        if (progress < 20) return 'Đang chuẩn bị...';
        if (progress < 50) return 'Đang chuyển đổi giọng nói sang văn bản...';
        if (progress < 80) return 'Đang phân tích nội dung y khoa...';
        if (progress < 100) return 'Đang hoàn tất...';
        return 'Đã hoàn thành!';
    }

    /**
     * Health check
     */
    @Get()
    async healthCheck() {
        const queueCounts = await this.audioQueue.getJobCounts();

        return {
            status: 'ok',
            service: 'voice-processing',
            queue: {
                waiting: queueCounts.waiting,
                active: queueCounts.active,
                completed: queueCounts.completed,
                failed: queueCounts.failed,
            },
            disclaimer: 'Đây là hệ thống hỗ trợ AI, không thay thế chẩn đoán của bác sĩ',
        };
    }
}
