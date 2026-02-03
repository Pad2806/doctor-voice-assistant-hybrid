/**
 * Audit Service
 * Logs all requests for compliance and security monitoring
 * Does NOT log sensitive medical content
 */
import { Injectable, Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

export interface AuditEntry {
    timestamp: string;
    action: string;
    ip?: string;
    userAgent?: string;
    filename?: string;
    fileSize?: number;
    jobId?: string;
    duration_ms?: number;
    status?: 'success' | 'error';
    errorMessage?: string;
}

@Injectable()
export class AuditService {
    private readonly logger = new Logger('AUDIT');
    private readonly logDir: string;

    constructor() {
        this.logDir = process.env.LOG_DIR || './logs';
        this.ensureLogDirectory();
    }

    private ensureLogDirectory(): void {
        if (!fs.existsSync(this.logDir)) {
            fs.mkdirSync(this.logDir, { recursive: true });
            this.logger.log(`Created log directory: ${this.logDir}`);
        }
    }

    /**
     * Log an audit entry
     * @param action - The action being performed
     * @param metadata - Additional metadata (DO NOT include medical content)
     */
    log(action: string, metadata: Partial<AuditEntry> = {}): void {
        const entry: AuditEntry = {
            timestamp: new Date().toISOString(),
            action,
            ...metadata,
        };

        // Log to console
        this.logger.log(JSON.stringify(entry));

        // Append to daily log file
        const today = new Date().toISOString().slice(0, 10);
        const logFile = path.join(this.logDir, `audit-${today}.log`);

        try {
            fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');
        } catch (error) {
            this.logger.error(`Failed to write audit log: ${error}`);
        }
    }

    /**
     * Log audio upload event
     */
    logUpload(metadata: {
        ip: string;
        filename: string;
        fileSize: number;
        userAgent?: string;
    }): void {
        this.log('AUDIO_UPLOAD', {
            ...metadata,
            status: 'success',
        });
    }

    /**
     * Log job completion
     */
    logJobComplete(jobId: string, durationMs: number, success: boolean, error?: string): void {
        this.log('JOB_COMPLETE', {
            jobId,
            duration_ms: durationMs,
            status: success ? 'success' : 'error',
            errorMessage: error,
        });
    }

    /**
     * Log API access
     */
    logAccess(action: string, ip: string, userAgent?: string): void {
        this.log(action, { ip, userAgent, status: 'success' });
    }

    /**
     * Get audit logs for a specific date (for admin purposes)
     */
    getLogsForDate(date: string): AuditEntry[] {
        const logFile = path.join(this.logDir, `audit-${date}.log`);

        if (!fs.existsSync(logFile)) {
            return [];
        }

        try {
            const content = fs.readFileSync(logFile, 'utf-8');
            return content
                .split('\n')
                .filter(line => line.trim())
                .map(line => JSON.parse(line));
        } catch (error) {
            this.logger.error(`Failed to read audit log: ${error}`);
            return [];
        }
    }
}
