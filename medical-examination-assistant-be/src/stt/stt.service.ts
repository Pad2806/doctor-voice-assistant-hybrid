/**
 * Local Whisper Service
 * Calls local PhoWhisper service instead of Groq Cloud API
 */
import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { ROLE_DETECTION_PROMPT, MEDICAL_TEXT_FIXER_PROMPT } from '../common/prompts/medical.prompts';

export interface TranscriptSegment {
    start: number;
    end: number;
    text: string;
}

export interface ProcessedSegment extends TranscriptSegment {
    role: 'Bác sĩ' | 'Bệnh nhân' | 'Người nói';
    raw_text: string;
    clean_text: string;
}

@Injectable()
export class SttService {
    private readonly logger = new Logger(SttService.name);
    private readonly whisperUrl: string;
    private readonly ollamaUrl: string;
    private readonly ollamaModel: string;

    constructor() {
        this.whisperUrl = process.env.WHISPER_URL || 'http://localhost:8000';
        this.ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
        this.ollamaModel = process.env.OLLAMA_MODEL || 'llama3:8b-instruct-q4_0';
    }

    /**
     * Call local PhoWhisper service to transcribe audio
     */
    async transcribeWithLocalWhisper(filePath: string): Promise<{
        text: string;
        segments: TranscriptSegment[];
    }> {
        this.logger.log(`🎤 Calling PhoWhisper: ${this.whisperUrl}/transcribe`);

        // Check file exists
        if (!fs.existsSync(filePath)) {
            throw new Error(`File not found: ${filePath}`);
        }

        const fileBuffer = fs.readFileSync(filePath);
        const formData = new FormData();
        formData.append('file', new Blob([fileBuffer]), path.basename(filePath));

        try {
            const response = await fetch(`${this.whisperUrl}/transcribe`, {
                method: 'POST',
                body: formData,
            });

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`PhoWhisper error: ${response.status} - ${errorText}`);
            }

            const data = await response.json();
            this.logger.log(`✅ Transcription received: ${data.text?.substring(0, 100)}...`);

            return {
                text: data.text || '',
                segments: data.segments || [],
            };
        } catch (error) {
            this.logger.error(`Failed to transcribe: ${error}`);
            throw error;
        }
    }

    /**
     * Call local Ollama with Retry Logic
     */
    async callOllama(
        prompt: string,
        retries = 3,
        jsonMode = false
    ): Promise<string> {
        let lastError: any;

        for (let i = 0; i < retries; i++) {
            try {
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout

                const response = await fetch(`${this.ollamaUrl}/api/generate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        model: this.ollamaModel,
                        prompt: prompt,
                        format: jsonMode ? 'json' : undefined,
                        stream: false,
                        temperature: 0.1,
                        options: {
                            num_ctx: 4096,
                        }
                    }),
                    signal: controller.signal,
                });

                clearTimeout(timeoutId);

                if (!response.ok) {
                    throw new Error(`Ollama error: ${response.status}`);
                }

                const data = await response.json();
                return data.response || '';
            } catch (error) {
                lastError = error;
                this.logger.warn(`Ollama attempt ${i + 1}/${retries} failed: ${error}`);
                await new Promise((resolve) => setTimeout(resolve, 2000));
            }
        }
        throw lastError;
    }

    /**
     * Detect speaker roles using local LLM
     */
    async detectSpeakerRoles(
        segments: { role: string; raw_text: string; start: number; end: number }[],
    ): Promise<{ role: string; raw_text: string; start: number; end: number }[]> {
        if (segments.length === 0) return segments;

        const conversationText = segments
            .map((seg, i) => `[${i}] "${seg.raw_text.trim()}"`)
            .join('\n');

        const prompt = `${ROLE_DETECTION_PROMPT}\n\nHỘI THOẠI:\n${conversationText}\n\nTrả về CHÍNH XÁC JSON array:`;

        try {
            this.logger.log('🔍 Detecting speaker roles with Ollama...');
            const responseText = await this.callOllama(prompt, 3, true);

            // Clean JSON
            let cleanJson = responseText;
            const match = responseText.match(/\[[\s\S]*\]/);
            if (match) cleanJson = match[0];

            const roleAssignments: { index: number; role: string }[] = JSON.parse(cleanJson);

            return segments.map((seg, i) => {
                const assignment = roleAssignments.find((r) => r.index === i);
                return assignment ? { ...seg, role: assignment.role } : seg;
            });
        } catch (error) {
            this.logger.error(`Role detection error: ${error}`);
            // Fallback: Return original segments
            return segments;
        }
    }

    /**
     * Fix medical terminology using local LLM
     */
    async fixMedicalText(text: string): Promise<string> {
        if (!text || text.trim().length === 0) return text;

        try {
            const prompt = `${MEDICAL_TEXT_FIXER_PROMPT}\n\nVĂN BẢN CẦN SỬA:\n${text}\n\nVĂN BẢN ĐÃ SỬA:`;
            // Only retry once for fixer to save time
            const response = await this.callOllama(prompt, 1, false);
            return response.trim() || text;
        } catch (error) {
            this.logger.warn(`Medical fixer failed, using original text: ${error}`);
            return text;
        }
    }

    /**
     * Main processing method - orchestrates STT pipeline
     */
    async processAudioFile(filePath: string): Promise<{
        success: boolean;
        segments: ProcessedSegment[];
        raw_text: string;
        num_speakers: number;
    }> {
        try {
            this.logger.log(`🎤 Processing audio file: ${filePath}`);

            // Step 1: Transcribe with PhoWhisper
            const transcription = await this.transcribeWithLocalWhisper(filePath);

            if (!transcription.text || transcription.text.trim().length === 0) {
                return {
                    success: true,
                    segments: [],
                    raw_text: '',
                    num_speakers: 0,
                };
            }

            // Step 2: Prepare segments
            const preparedSegments = transcription.segments.length > 0
                ? transcription.segments.map((seg) => ({
                    role: 'Người nói',
                    raw_text: seg.text,
                    start: seg.start,
                    end: seg.end,
                }))
                : [{
                    role: 'Người nói',
                    raw_text: transcription.text,
                    start: 0,
                    end: 0,
                }];

            // Step 3: Detect speaker roles (Optional - can be skipped if too slow)
            let segmentsWithRoles = preparedSegments;
            try {
                segmentsWithRoles = await this.detectSpeakerRoles(preparedSegments);
            } catch (err) {
                this.logger.warn('Skipping role detection due to error');
            }

            // Step 4: Fix medical terminology
            this.logger.log('🩺 Fixing medical terminology...');
            const processedSegments: ProcessedSegment[] = [];

            for (const seg of segmentsWithRoles) {
                // Parallel processing could be faster but serial is safer for weak hardware
                const clean_text = await this.fixMedicalText(seg.raw_text);
                processedSegments.push({
                    start: seg.start,
                    end: seg.end,
                    text: clean_text,
                    role: seg.role as 'Bác sĩ' | 'Bệnh nhân' | 'Người nói',
                    raw_text: seg.raw_text,
                    clean_text,
                });
            }

            this.logger.log('✅ Processing complete!');

            return {
                success: true,
                segments: processedSegments,
                raw_text: transcription.text,
                num_speakers: 2,
            };
        } catch (error) {
            this.logger.error(`❌ Processing error: ${error}`);
            // Propagate error so controller knows
            throw error;
        }
    }
}
