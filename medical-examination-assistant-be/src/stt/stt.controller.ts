/**
 * STT Controller
 * Handles synchronous Speech-to-Text requests (Legacy support for frontend)
 */
import {
    Controller,
    Post,
    UploadedFile,
    UseInterceptors,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as path from 'path';
import { SttService } from './stt.service';

@Controller('stt')
export class SttController {
    private readonly logger = new Logger(SttController.name);

    constructor(private readonly sttService: SttService) { }

    @Post()
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: './uploads',
                filename: (_, file, cb) => {
                    const uniqueName = `${Date.now()}_sync_${Math.random().toString(36).substring(7)}${path.extname(file.originalname)}`;
                    cb(null, uniqueName);
                },
            }),
            limits: { fileSize: 50 * 1024 * 1024 }, // 50MB
        }),
    )
    async transcribe(@UploadedFile() file: Express.Multer.File) {
        if (!file) {
            throw new HttpException('No audio file provided', HttpStatus.BAD_REQUEST);
        }

        this.logger.log(`🎤 Synchronous STT request: ${file.originalname}`);

        try {
            const result = await this.sttService.processAudioFile(file.path);

            // Clean up file after synchronous processing
            // require('fs').unlinkSync(file.path);

            return result;
        } catch (error) {
            this.logger.error(`STT Failed: ${error}`);
            throw new HttpException(
                'Transcription failed',
                HttpStatus.INTERNAL_SERVER_ERROR,
            );
        }
    }
}
