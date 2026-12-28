import {
  GoogleGenAI,
  ThinkingLevel,
  type Content,
  type FunctionDeclaration,
  type Part,
} from '@google/genai';
import { NextRequest, NextResponse } from 'next/server';
import { convertCadBufferToRuBim, type CadInputFormat } from '@/lib/cad-converter';
import { callExternalMcpTool } from '@/lib/mcp-client';
import {
  convertJsonSchemaToGeminiSchema,
  executeRubimTool,
  RUBIM_AI_FUNCTION_DECLARATIONS,
} from '@/lib/ai-copilot-tools';
import type { LibraryComponent } from '@/lib/library-types';
import type {
  AiComponentDraft,
  AiThinkingMode,
  AiToolInvocationTrace,
  ChatFileAttachment,
  ExternalMcpServerConfig,
  PickedSceneElement,
} from '@/lib/ai-copilot-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

const MAX_TOOL_STEPS = 7;

const SYSTEM_INSTRUCTION = `Ты — ведущий AI BIM-инженер и конструктор системы RuBIM Component Viewer (Autodesk Revit C# API / Graphisoft Archicad GDL / однолинейные схемы ГОСТ).
Отвечай всегда по-русски, кратко, чётко, с конкретными числами в миллиметрах и проверками инвариантов.

ИНЖЕНЕРНЫЕ ИНВАРИАНТЫ RuBIM (ОБЯЗАТЕЛЬНО СОБЛЮДАТЬ):
1. Единая система координат: din_center_x_back_y_center_z строго в миллиметрах.
   - X: -W/2 .. +W/2 (влево / вправо)
   - Y: 0 (задняя спинка / DIN-рейка) .. +depth (фасад)
   - Z: -H/2 (верх) .. +H/2 (низ)
2. Связь 2D ↔ 3D коннекторов:
   - pos3d.x = pos2d.x - width/2
   - pos3d.z = pos2d.y - height/2
   - У каждого порта задавай inwardOffsetMm (глубина захода трубы или жилы провода в мм, для расчёта L_cut).
3. Порог Revit ShortCurveTolerance: все примитивы и рёбра должны быть >= 0.85 мм.
4. При создании компонента по PDF/PNG/CAD или при правке выделенных 2D/3D элементов:
   - Всегда вызывай соответствующий инструмент (rubim_propose_new_component или rubim_propose_component_patch), чтобы пользователь увидел результат в 2D/3D/УГО-вьюпорте и подтвердил сохранение!
   - Если в вопросе прикреплён STEP/DXF/STL/GLB/SVG, сначала можешь вызвать rubim_convert_attached_cad или использовать приложенную сводку CAD-конвертера, а затем собрать или доработать черновик.
   - При редактировании выбранной на 3D-сцене детали (указан nodeIndex) используй rubim_propose_component_patch с операциями patchNodesJsonText (replace/add/remove), не ломая остальные узлы модели.
   - Если подключены внешние MCP-инструменты (префикс ext_), используй их при необходимости для получения каталогов, параметров или расчётов.`;

interface CopilotRequestBody {
  messages?: Array<{ role: 'user' | 'assistant'; text: string }>;
  thinkingMode?: AiThinkingMode;
  currentComponent?: LibraryComponent | null;
  attachments?: ChatFileAttachment[];
  pickedElements?: PickedSceneElement[];
  externalMcpServers?: ExternalMcpServerConfig[];
}

function summarizeCurrentComponent(comp: LibraryComponent): string {
  const dims = comp.meta.dimensionsMm;
  const nodes = comp.geometry3dJson?.nodes ?? [];
  const nodeLines = nodes.slice(0, 40).map((n, idx) => {
    const name = n.name || `node_${idx}`;
    if (n.type === 'box') {
      return `  [${idx}] box "${name}" mat=${n.material} size=[${n.sizeMm.join(',')}] pos=[${n.positionMm.join(',')}]`;
    }
    if (n.type === 'cylinder') {
      return `  [${idx}] cylinder "${name}" mat=${n.material} r=${n.radiusTopMm}/${n.radiusBottomMm} h=${n.heightMm} pos=[${n.positionMm.join(',')}]`;
    }
    if (n.type === 'extrudeProfile') {
      return `  [${idx}] extrudeProfile "${name}" mat=${n.material} axis=${n.extrudeAxis ?? 'x'} width=${n.widthMm} pts=${n.points.length}`;
    }
    return `  [${idx}] faceLabel "${name}" title="${n.title}" pos=[${n.positionMm.join(',')}]`;
  });

  const connLines = comp.connectors.slice(0, 32).map(
    (c) =>
      `  - ${c.id} (${c.label}, ${c.role}, inward=${c.inwardOffsetMm ?? 'не задан'} мм) 2D=(${c.pos2d.x},${c.pos2d.y},${c.pos2d.side}) 3D=(${c.pos3d.x},${c.pos3d.y},${c.pos3d.z},${c.pos3d.side})`
  );

  return [
    `АКТИВНЫЙ КОМПОНЕНТ ВО ВЬЮПОРТЕ:`,
    `- ID: ${comp.id}`,
    `- Код: ${comp.code}`,
    `- Категория: ${comp.categoryPath.join(' / ')}`,
    `- Название: ${comp.meta.title ?? comp.code}`,
    `- Домен: ${comp.meta.domain ?? 'electrical'}`,
    dims ? `- Габариты: ${dims.width} × ${dims.height} × ${dims.depth} мм` : '',
    `- Материалы 3d.json: ${comp.geometry3dJson ? Object.entries(comp.geometry3dJson.materials).map(([k, m]) => `${k}:${m.color}`).join(', ') : 'используется 3d.js'}`,
    nodes.length > 0 ? `- Узлы 3d.json (${nodes.length}):\n${nodeLines.join('\n')}` : '',
    connLines.length > 0 ? `- Коннекторы (${comp.connectors.length}):\n${connLines.join('\n')}` : '- Коннекторов нет',
  ]
    .filter(Boolean)
    .join('\n');
}

function formatPickedElementsContext(picked: PickedSceneElement[]): string {
  if (!picked.length) return '';
  const lines = picked.map((el, i) => {
    if (el.kind === '3d_part') {
      return `${i + 1}. [3D ДЕТАЛЬ] nodeIndex=${el.nodeIndex}${
        el.partIndex !== undefined ? `, partIndex=${el.partIndex}` : ''
      }, тип=${el.nodeType}, имя="${el.name}", материал=${el.materialKey ?? '—'} (${
        el.colorHex ?? '—'
      }), размер=${el.sizeMm ? el.sizeMm.join('×') + ' мм' : '—'}, центр=${
        el.positionMm ? el.positionMm.join(', ') + ' мм' : '—'
      }`;
    }
    if (el.kind === '2d_element') {
      return `${i + 1}. [2D SVG ЭЛЕМЕНТ] tag=<${el.tagName}>, index=${
        el.elementIndex
      }, id="${el.svgElementId ?? '—'}", bbox=(x=${el.bboxMm.x}, y=${el.bboxMm.y}, w=${
        el.bboxMm.width
      }, h=${el.bboxMm.height} мм), stroke=${el.stroke ?? '—'}, fill=${
        el.fill ?? '—'
      }, snippet=${el.outerSvgSnippet.slice(0, 260)}`;
    }
    return `${i + 1}. [КОННЕКТОР / ПОРТ] id="${el.connectorId}", label="${
      el.label
    }", роль=${el.role}, inwardOffsetMm=${el.inwardOffsetMm ?? '—'} мм, 2D=(${
      el.pos2d.x
    }, ${el.pos2d.y}, ${el.pos2d.side}), 3D=(${el.pos3d.x}, ${el.pos3d.y}, ${
      el.pos3d.z
    }, ${el.pos3d.side})`;
  });

  return `ВЫБРАННЫЕ ПОЛЬЗОВАТЕЛЕМ ЭЛЕМЕНТЫ НА 2D/3D-СЦЕНЕ (ПРАВИТЬ ПРЕЖДЕ ВСЕГО ИХ):\n${lines.join('\n')}`;
}

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || !apiKey.trim()) {
      return NextResponse.json(
        {
          error:
            'GEMINI_API_KEY не настроен на сервере. Добавьте ключ в Settings > Secrets и перезапустите приложение.',
        },
        { status: 500 }
      );
    }

    const body = (await req.json()) as CopilotRequestBody;
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    const attachments = Array.isArray(body.attachments) ? body.attachments : [];
    const pickedElements = Array.isArray(body.pickedElements) ? body.pickedElements : [];
    const externalMcpServers = Array.isArray(body.externalMcpServers)
      ? body.externalMcpServers.filter((s) => s.enabled && s.tools?.length > 0)
      : [];

    if (rawMessages.length === 0) {
      return NextResponse.json({ error: 'Передайте хотя бы одно сообщение.' }, { status: 400 });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const toolTraces: AiToolInvocationTrace[] = [];
    const draftHolder: { current: AiComponentDraft | null } = { current: null };

    // 1. Подготавливаем пользовательские части для последнего сообщения (мультимодальные файлы + CAD-резюме + 2D/3D пики)
    const attachmentParts: Part[] = [];
    const attachmentSummaries: string[] = [];

    for (const att of attachments.slice(0, 8)) {
      if ((att.kind === 'image' || att.kind === 'pdf') && att.base64) {
        attachmentParts.push({
          inlineData: {
            mimeType: att.mimeType || (att.kind === 'pdf' ? 'application/pdf' : 'image/png'),
            data: att.base64,
          },
        });
        attachmentSummaries.push(
          `[Вложение ${att.kind.toUpperCase()}] id="${att.id}", файл="${att.name}", mime=${att.mimeType}, size=${att.sizeBytes} байт`
        );
      } else if (att.kind === 'cad') {
        try {
          const buf = att.base64
            ? Buffer.from(att.base64, 'base64')
            : Buffer.from(att.textContent ?? '', 'utf8');
          const cadRes = await convertCadBufferToRuBim({
            buffer: buf,
            options: {
              filename: att.name,
              format: 'auto' as CadInputFormat,
            },
          });
          toolTraces.push({
            id: `cad_${att.id}`,
            toolName: `auto_cad_parse(${att.name})`,
            source: 'cad',
            status: 'ok',
            summary: `${cadRes.diagnostics.detectedFormat.toUpperCase()}: ${cadRes.diagnostics.normalizedDimensionsMm.width}×${cadRes.diagnostics.normalizedDimensionsMm.height}×${cadRes.diagnostics.normalizedDimensionsMm.depth} мм, ${cadRes.diagnostics.partsCount} дет.`,
          });
          attachmentSummaries.push(
            `[Вложение CAD] id="${att.id}", файл="${att.name}", формат=${cadRes.diagnostics.detectedFormat}, габариты=${cadRes.diagnostics.normalizedDimensionsMm.width}×${cadRes.diagnostics.normalizedDimensionsMm.height}×${cadRes.diagnostics.normalizedDimensionsMm.depth} мм, деталей=${cadRes.diagnostics.partsCount}, кандидатов портов=${cadRes.diagnostics.anchorCandidates.length}. Детали: ${cadRes.diagnostics.parts
              .slice(0, 8)
              .map(
                (p) =>
                  `${p.name}(${p.colorHex}, ${p.boundsMm.size.join('×')} мм)`
              )
              .join('; ')}`
          );
        } catch (cadErr) {
          const msg = cadErr instanceof Error ? cadErr.message : 'Ошибка разбора CAD';
          attachmentSummaries.push(
            `[Вложение CAD] id="${att.id}", файл="${att.name}" (предварительный авторазбор: ${msg})`
          );
        }
        if (att.textContent && att.textContent.length <= 24_000) {
          attachmentSummaries.push(`Фрагмент текста ${att.name}:\n${att.textContent.slice(0, 8000)}`);
        }
      } else if (att.textContent) {
        attachmentSummaries.push(
          `[Вложение ${att.kind.toUpperCase()}] id="${att.id}", файл="${att.name}":\n${att.textContent.slice(0, 18_000)}`
        );
      }
    }

    // 2. Собираем историю Content[] для Gemini
    const contents: Content[] = rawMessages.slice(-12).map((msg, idx, arr) => {
      const isLastUser = msg.role === 'user' && idx === arr.length - 1;
      if (!isLastUser) {
        return {
          role: msg.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: msg.text }],
        };
      }

      const contextBlocks: string[] = [];
      if (body.currentComponent) {
        contextBlocks.push(summarizeCurrentComponent(body.currentComponent));
      }
      if (pickedElements.length > 0) {
        contextBlocks.push(formatPickedElementsContext(pickedElements));
      }
      if (attachmentSummaries.length > 0) {
        contextBlocks.push(`ПРИКРЕПЛЁННЫЕ ФАЙЛЫ:\n${attachmentSummaries.join('\n\n')}`);
      }

      const combinedPrompt = [
        ...contextBlocks,
        `ЗАПРОС ПОЛЬЗОВАТЕЛЯ:\n${msg.text}`,
      ].join('\n\n---\n\n');

      return {
        role: 'user',
        parts: [...attachmentParts, { text: combinedPrompt }],
      };
    });

    // 3. Регистрируем внешние MCP-инструменты в декларациях функций
    const externalToolMap = new Map<
      string,
      { server: ExternalMcpServerConfig; originalToolName: string }
    >();
    const externalDeclarations: FunctionDeclaration[] = [];

    externalMcpServers.forEach((srv, sIdx) => {
      srv.tools.forEach((tool, tIdx) => {
        const safeName = `ext_s${sIdx}_${tIdx}_${tool.name.replace(/[^a-zA-Z0-9_]/g, '_')}`.slice(
          0,
          60
        );
        externalToolMap.set(safeName, {
          server: srv,
          originalToolName: tool.name,
        });
        const convertedParams = convertJsonSchemaToGeminiSchema(tool.inputSchema);
        externalDeclarations.push({
          name: safeName,
          description: `[Внешний MCP "${srv.name}": ${tool.name}] ${
            tool.description || 'Вызов инструмента внешнего MCP-сервера'
          }`,
          ...(convertedParams ? { parameters: convertedParams } : {}),
        });
      });
    });

    const allDeclarations = [...RUBIM_AI_FUNCTION_DECLARATIONS, ...externalDeclarations];
    const thinkingLevel =
      body.thinkingMode === 'deep' ? ThinkingLevel.HIGH : ThinkingLevel.LOW;
    const modelName = 'gemini-4-hydrogen';

    // 4. Многошаговый цикл Function Calling
    let finalText = '';
    for (let step = 0; step < MAX_TOOL_STEPS; step++) {
      const response = await ai.models.generateContent({
        model: modelName,
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          thinkingConfig: { thinkingLevel },
          tools: [{ functionDeclarations: allDeclarations }],
        },
      });

      const modelContent = response.candidates?.[0]?.content;
      const functionCalls = response.functionCalls;

      if (!functionCalls || functionCalls.length === 0) {
        finalText = (response.text ?? '').trim();
        break;
      }

      if (modelContent) {
        contents.push(modelContent);
      }

      const responseParts: Part[] = [];
      for (const call of functionCalls) {
        const callName = call.name || '';
        const callArgs =
          call.args && typeof call.args === 'object'
            ? (call.args as Record<string, unknown>)
            : {};

        const extMapping = externalToolMap.get(callName);
        if (extMapping) {
          try {
            const mcpRes = await callExternalMcpTool(
              extMapping.server,
              extMapping.originalToolName,
              callArgs
            );
            toolTraces.push({
              id: `mcp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              toolName: extMapping.originalToolName,
              source: 'external_mcp',
              serverName: extMapping.server.name,
              status: 'ok',
              summary: mcpRes.text.slice(0, 120),
            });
            responseParts.push({
              functionResponse: {
                id: call.id,
                name: callName,
                response: { result: mcpRes.text },
              },
            });
          } catch (mcpErr) {
            const errMsg =
              mcpErr instanceof Error ? mcpErr.message : 'Ошибка вызова внешнего MCP';
            toolTraces.push({
              id: `mcp_err_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              toolName: extMapping.originalToolName,
              source: 'external_mcp',
              serverName: extMapping.server.name,
              status: 'error',
              summary: errMsg,
            });
            responseParts.push({
              functionResponse: {
                id: call.id,
                name: callName,
                response: { error: errMsg },
              },
            });
          }
          continue;
        }

        const rubimRes = await executeRubimTool(callName, callArgs, {
          currentComponent: body.currentComponent,
          attachments,
          onDraftProduced: (draft) => {
            draftHolder.current = draft;
          },
        });

        toolTraces.push({
          id: `rb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          toolName: callName,
          source: 'rubim',
          status: rubimRes.ok ? 'ok' : 'error',
          summary: rubimRes.traceSummary,
        });

        responseParts.push({
          functionResponse: {
            id: call.id,
            name: callName,
            response: rubimRes.ok
              ? { result: rubimRes.result }
              : { error: (rubimRes.result as { error?: string })?.error ?? 'Ошибка инструмента' },
          },
        });
      }

      contents.push({
        role: 'user',
        parts: responseParts,
      });
    }

    if (!finalText && draftHolder.current) {
      finalText = `Подготовлен черновик **${draftHolder.current.code}**: ${draftHolder.current.changeSummary}. Проверьте модель в 2D/3D/УГО-вьюпорте и нажмите «Сохранить в библиотеку».`;
    }

    return NextResponse.json({
      ok: true,
      text: finalText || 'Готово.',
      modelUsed: `${modelName} (${body.thinkingMode === 'deep' ? 'HIGH' : 'LOW'})`,
      toolTraces,
      draft: draftHolder.current,
    });
  } catch (err) {
    console.error('Ошибка AI Copilot API:', err);
    const rawMsg = err instanceof Error ? err.message : 'Внутренняя ошибка AI Copilot';
    const isAuthErr =
      /API_KEY_INVALID|PERMISSION_DENIED|403|401|API key/i.test(rawMsg);
    const isQuotaErr = /RESOURCE_EXHAUSTED|429/i.test(rawMsg);

    return NextResponse.json(
      {
        error: isAuthErr
          ? 'Ошибка авторизации Gemini API: проверьте GEMINI_API_KEY в Settings > Secrets.'
          : isQuotaErr
          ? 'Превышен лимит запросов к модели (429). Повторите чуть позже или переключитесь на быстрый режим.'
          : rawMsg,
      },
      { status: isQuotaErr ? 429 : 500 }
    );
  }
}
