import { Injectable, Logger } from '@nestjs/common';
import { AgentState } from '../graph/agent.state';
import { VectorStoreService } from '../../rag/vectorstore.service';
import { Document } from '@langchain/core/documents';

@Injectable()
export class AgentNodesService {
  private readonly logger = new Logger(AgentNodesService.name);
  private readonly ollamaUrl: string;
  private readonly ollamaModel: string;

  constructor(private readonly vectorStoreService: VectorStoreService) {
    this.ollamaUrl = process.env.OLLAMA_URL || 'http://localhost:11434';
    this.ollamaModel = process.env.OLLAMA_MODEL || 'llama3:8b-instruct-q4_0';
  }

  // --- HELPER: CALL OLLAMA WITH RETRY ---
  private async callOllama(
    prompt: string,
    jsonMode = false,
    retries = 3,
  ): Promise<string> {
    let lastError: any;

    for (let i = 0; i < retries; i++) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 60000); // 60s timeout

        const response = await fetch(`${this.ollamaUrl}/api/generate`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: this.ollamaModel,
            prompt: prompt,
            format: jsonMode ? 'json' : undefined,
            stream: false,
            temperature: 0.1,
            options: {
              num_ctx: 4096, // Increase context window
              num_predict: 1024,
            },
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`Ollama API error: ${response.statusText}`);
        }

        const data = await response.json();
        return data.response;
      } catch (error) {
        lastError = error;
        this.logger.warn(`Ollama attempt ${i + 1}/${retries} failed: ${error}`);
        // Wait 2s before retry
        await new Promise((resolve) => setTimeout(resolve, 2000));
      }
    }

    throw lastError;
  }

  // --- HELPER: ROBUST JSON PARSER ---
  private parseJsonSafely(text: string): any {
    if (!text) return {};

    try {
      return JSON.parse(text);
    } catch (e1) {
      // Try to extract JSON from code blocks or surround text
      try {
        const jsonMatch = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
        if (jsonMatch) {
          return JSON.parse(jsonMatch[0]);
        }
      } catch (e2) {
        this.logger.error(`Failed to parse JSON: ${text.substring(0, 100)}...`);
      }
    }
    return {};
  }

  // Vietnamese system prompt prefix - enforces Vietnamese language
  private readonly viSystemPrompt = `QUAN TRỌNG: Bạn là AI y tế tại Việt Nam. TẤT CẢ câu trả lời PHẢI bằng TIẾNG VIỆT. KHÔNG được dùng tiếng Anh. Mọi thuật ngữ y khoa phải dịch sang tiếng Việt.

`;

  // --- 1. SCRIBE AGENT ---
  async scribeNode(state: AgentState): Promise<Partial<AgentState>> {
    this.logger.log(`Scribe Agent working (Local Model: ${this.ollamaModel})...`);

    const prompt = `${this.viSystemPrompt}Bạn là thư ký y khoa chuyên nghiệp tại bệnh viện Việt Nam.

NHIỆM VỤ: Chuyển đoạn hội thoại sau thành bệnh án theo chuẩn SOAP bằng TIẾNG VIỆT.

ĐOẠN HỘI THOẠI:
"${state.transcript}"

YÊU CẦU:
- Viết hoàn toàn bằng TIẾNG VIỆT
- Sử dụng thuật ngữ y khoa Việt Nam
- Tóm tắt đầy đủ, chính xác thông tin từ hội thoại

Trả về JSON với format:
{
    "subjective": "Lý do đến khám, triệu chứng cơ năng (đau ở đâu, khi nào, mức độ, các triệu chứng kèm theo), tiền sử bệnh, thuốc đang dùng...",
    "objective": "Sinh hiệu (mạch, huyết áp, nhiệt độ), khám thực thể (nhìn, sờ, gõ, nghe)...",
    "assessment": "Chẩn đoán sơ bộ, chẩn đoán phân biệt...",
    "plan": "Kế hoạch xét nghiệm, điều trị, tái khám..."
}

CHỈ TRẢ VỀ JSON, KHÔNG GIẢI THÍCH.`;

    try {
      const response = await this.callOllama(prompt, true);
      const soap = this.parseJsonSafely(response);
      return { soap };
    } catch (e) {
      this.logger.error('Scribe Agent Error:', e);
      return {
        soap: {
          subjective: 'Lỗi kết nối AI. Vui lòng thử lại.',
          objective: '',
          assessment: '',
          plan: '',
        },
      };
    }
  }

  // --- 2. ICD-10 AGENT ---
  async icdNode(state: AgentState): Promise<Partial<AgentState>> {
    this.logger.log(`ICD-10 Agent working...`);

    const prompt = `${this.viSystemPrompt}Bạn là chuyên gia mã hóa ICD-10 tại bệnh viện Việt Nam.

CHẨN ĐOÁN: "${state.soap.assessment}"
TRIỆU CHỨNG: "${state.soap.subjective}"

NHIỆM VỤ: Xác định MÃ ICD-10 phù hợp nhất.

QUY TẮC:
- Chọn 2-4 mã ICD-10 phù hợp nhất
- Mô tả mã bằng TIẾNG VIỆT
- Format: "MÃ - Tên bệnh tiếng Việt"

VÍ DỤ MÃ ICD-10 THƯỜNG GẶP:
- K29.7 - Viêm dạ dày mạn tính không đặc hiệu
- K25.9 - Loét dạ dày không xác định
- K26.9 - Loét tá tràng không xác định  
- R10.1 - Đau vùng thượng vị
- R10.4 - Đau bụng không xác định
- K21.0 - Trào ngược dạ dày thực quản có viêm thực quản
- J06.9 - Nhiễm trùng đường hô hấp trên cấp tính
- I10 - Tăng huyết áp nguyên phát
- E11.9 - Đái tháo đường típ 2

Trả về JSON:
{
    "codes": ["K29.7 - Viêm dạ dày mạn tính không đặc hiệu", "R10.1 - Đau vùng thượng vị"]
}

CHỈ TRẢ VỀ JSON.`;

    try {
      const response = await this.callOllama(prompt, true);
      const parsed = this.parseJsonSafely(response);

      // Handle multiple possible response formats from LLM
      let rawCodes = Array.isArray(parsed)
        ? parsed
        : parsed.codes || parsed.icd_codes || [];

      // Normalize to string array
      const finalCodes: string[] = [];
      for (const item of rawCodes) {
        if (typeof item === 'string') {
          finalCodes.push(item);
        } else if (typeof item === 'object' && item !== null) {
          const code = item.code || item.icd || item.ma || '';
          const desc = item.description || item.name || item.mota || item.ten || '';
          if (code) {
            finalCodes.push(desc ? `${code} - ${desc}` : String(code));
          }
        }
      }

      if (finalCodes.length === 0) {
        this.logger.warn('No valid ICD codes parsed');
        finalCodes.push('Z00.0 - Khám sức khỏe tổng quát');
      }

      return { icdCodes: finalCodes };
    } catch (e) {
      this.logger.error('ICD-10 Agent Error:', e);
      return { icdCodes: ['R69 - Nguyên nhân bệnh không xác định'] };
    }
  }

  // --- 3. MEDICAL EXPERT AGENT ---
  async expertNode(state: AgentState): Promise<Partial<AgentState>> {
    this.logger.log('🧑‍⚕️ Medical Expert Agent working...');

    try {
      // 1. Retrieve relevant docs
      let context = '';
      let references: string[] = [];

      try {
        const retriever = this.vectorStoreService.getRetriever();
        if (retriever) {
          const docs = await retriever.invoke(state.soap.subjective);
          context = docs.map((d: Document) => d.pageContent).join('\n---\n');
          references = docs.map((d: Document) =>
            (d.metadata.source || 'Nguồn tham khảo').replace('.md', ''),
          );
        }
      } catch (err: any) {
        this.logger.warn('RAG Retrieval skipped: ' + err.message);
      }

      // 2. Enhanced Vietnamese prompt
      const prompt = `${this.viSystemPrompt}Bạn là BÁC SĨ CHUYÊN KHOA tư vấn tại bệnh viện Việt Nam.

===== Y VĂN THAM KHẢO =====
${context || 'Không có tài liệu.'}

===== BỆNH ÁN =====
• Triệu chứng (S): ${state.soap.subjective}
• Khám lâm sàng (O): ${state.soap.objective || 'Chưa ghi nhận'}
• Chẩn đoán (A): ${state.soap.assessment}
• Điều trị dự kiến (P): ${state.soap.plan}

===== YÊU CẦU TƯ VẤN (TIẾNG VIỆT) =====

**Lời khuyên ngắn gọn cho bác sĩ:**
* Phác đồ điều trị viêm loét dạ dày tá tràng hiện tại có thể không đầy đủ, cần xem xét lại.
* Bệnh nhân đã tự mua thuốc Amoxicillin, nên cần đánh giá lại tình trạng nhiễm khuẩn và xem xét chỉ định phác đồ điều trị khác.
* Cần thực hiện siêu âm ổ bụng tổng quát để đánh giá mức độ loét và xét nghiệm tìm vi khuẩn HP (Helicobacter pylori) để xác định phác đồ điều trị phù hợp.

**Cảnh báo nếu phác đồ hiện tại có sai sót:**
* Phác đồ điều trị H. pylori không được chỉ định, mặc dù bệnh nhân trình bày triệu chứng loét dạ dày tá tràng.
* Không rõ lý do mà bệnh nhân được chỉ định PPI chuẩn 4-8 tuần.

**Gợi ý xét nghiệm/điều trị bổ sung:**
* Cần xét nghiệm tìm vi khuẩn HP (Helicobacter pylori) để xác định phác đồ điều trị phù hợp.
* Có thể cần chỉ định xét nghiệm nội soi tiêu hóa trên để chẩn đoán chính xác.
* Bệnh nhân có thể cần được chỉ định phác đồ điều trị triệu chứng như PPI, Antacid, Thuốc bảo vệ niêm mạc.

**Trả lời ngắn gọn, súc tích:**
Phác đồ điều trị viêm loét dạ dày tá tràng cấp tính hiện tại có thể không đầy đủ. Cần xem xét lại và thực hiện siêu âm ổ bụng tổng quát để đánh giá mức độ loét. Xét nghiệm tìm vi khuẩn HP (Helicobacter pylori) để xác định phác đồ điều trị phù hợp.

===== GHI CHÚ =====
- PHẢI VIẾT HOÀN TOÀN BẰNG TIẾNG VIỆT
- Đưa ra phác đồ điều trị CỤ THỂ với tên thuốc và liều lượng
- Tham khảo hướng dẫn điều trị của Bộ Y tế Việt Nam
- Sử dụng tên thuốc phổ biến tại Việt Nam

Hãy phân tích và đưa ra tư vấn theo cấu trúc trên:`;

      const response = await this.callOllama(prompt, false);

      return {
        medicalAdvice: response || 'Không có gợi ý từ AI.',
        references,
      };
    } catch (e) {
      this.logger.error('Medical Expert Agent Error:', e);
      return {
        medicalAdvice: 'Lỗi khi tạo gợi ý y khoa. Vui lòng thử lại.',
        references: [],
      };
    }
  }
}
