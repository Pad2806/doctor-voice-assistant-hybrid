/**
 * Medical Response Interfaces
 * Type definitions for medical AI analysis responses
 */

export interface DifferentialDiagnosis {
    diagnosis: string;
    probability: 'high' | 'medium' | 'low';
    icd_code?: string;
    reasoning?: string;
}

export interface SOAPNote {
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
}

export interface MedicalAnalysisResponse {
    /** Confidence score from 0.0 to 1.0 */
    confidence: number;

    /** Mandatory disclaimer for AI-generated content */
    disclaimer: string;

    /** SOAP format medical note */
    soap: SOAPNote;

    /** List of possible diagnoses ranked by probability */
    differential_diagnosis: DifferentialDiagnosis[];

    /** Critical warning signs that need immediate attention */
    red_flags: string[];

    /** Relevant ICD-10/ICD-11 codes */
    icd_codes: string[];

    /** Recommended next steps (tests, treatments) */
    recommendations: string[];

    /** Processing metadata */
    metadata?: {
        model_used: string;
        processing_time_ms: number;
        transcript_length: number;
    };
}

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

export interface STTResponse {
    success: boolean;
    segments: ProcessedSegment[];
    raw_text: string;
    num_speakers: number;
}

export interface JobResult {
    status: 'COMPLETED' | 'FAILED' | 'PROCESSING';
    stt?: STTResponse;
    analysis?: MedicalAnalysisResponse;
    error?: string;
    disclaimer: string;
}
