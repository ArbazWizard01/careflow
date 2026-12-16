import { Injectable } from '@nestjs/common';
import type { AssistBlock } from '@careflow/shared';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user';
import { PublicHttpException } from '../../common/filters/http-exception-filter';
import { AssistConfig } from './assist-config';
import {
  educationReply,
  emergencyReply,
  isUrgentConcern,
  minimize,
  SCOPE_REPLY,
  screenMessage,
} from './assist-policy';
import { ConversationService } from './conversation-service';
import { doctorNavigation } from './doctor-navigation';
import { GeminiFailure, GeminiProvider } from './gemini-provider';
import { InvalidToolArguments, ToolRegistry } from './tool-registry';
import { UsageService } from './usage-service';

@Injectable()
export class AssistService {
  constructor(
    private readonly config: AssistConfig,
    private readonly conversations: ConversationService,
    private readonly usage: UsageService,
    private readonly tools: ToolRegistry,
    private readonly provider: GeminiProvider,
  ) {}

  async send(
    user: AuthenticatedUser,
    conversationId: string,
    requestId: string,
    value: string,
  ) {
    const input = value.trim();
    if (!input || Array.from(input).length > this.config.length)
      throw new PublicHttpException(
        'Enter a message within the displayed character limit.',
        400,
      );
    const prior = await this.conversations.existing(
      user.id,
      conversationId,
      requestId,
    );
    if (prior.length)
      return { messages: prior, usage: await this.usage.info(user.id) };
    const policy = screenMessage(input, this.config);
    if (!this.config.enabled && !policy)
      throw new PublicHttpException(
        'CareAssist is unavailable. Use Find doctors or My appointments to manage your visit.',
        503,
      );

    const lease = await this.usage.reserve(user.id, {
      conversationId,
      requestId,
    });
    if (!lease)
      return {
        messages: await this.conversations.existing(
          user.id,
          conversationId,
          requestId,
        ),
        usage: await this.usage.info(user.id),
      };
    try {
      // Recheck after the reservation. Another tab may have completed this request ID.
      const duplicate = await this.conversations.existing(
        user.id,
        conversationId,
        requestId,
      );
      if (duplicate.length)
        return { messages: duplicate, usage: await this.usage.info(user.id) };
      const prompt = minimize(input);
      let answer: { text: string; blocks: AssistBlock[] };
      if (policy) answer = { text: policy, blocks: [] };
      else {
        const priorTurns = await this.conversations.context(
          user.id,
          conversationId,
        );
        const recent = priorTurns
          .filter(({ role }) => role === 'USER')
          .map(({ text }) => text);
        const directory = priorTurns
          .flatMap(({ blocks }) => blocks)
          .reverse()
          .find(
            (block) =>
              block.kind === 'doctors' ||
              block.kind === 'slots' ||
              block.kind === 'specializations',
          );
        const navigation = doctorNavigation(
          prompt,
          recent,
          !!directory,
          directory?.kind === 'doctors' || directory?.kind === 'slots',
        );
        if (navigation) {
          if (recent.slice(-2).some(isUrgentConcern))
            answer = { text: emergencyReply(this.config), blocks: [] };
          else if (navigation.type === 'clarify')
            answer = {
              text: 'What general concern or specialty would you like help finding? You can leave out names, records and personal details.',
              blocks: [],
            };
          else
            answer = await this.tools.navigate(navigation, prompt, directory);
        } else {
          const quick = await this.tools.quick(user, prompt);
          if (quick) {
            answer =
              recent.slice(-2).some(isUrgentConcern) &&
              quick.blocks.some(
                ({ kind }) => kind === 'doctors' || kind === 'slots',
              )
                ? { text: emergencyReply(this.config), blocks: [] }
                : quick;
          } else {
            const calls = await this.provider.generate(
              [
                ...priorTurns.map(({ role, text }) => ({
                  role: role === 'USER' ? 'user' : 'model',
                  parts: [{ text: minimize(text) }],
                })),
                { role: 'user', parts: [{ text: prompt }] },
              ],
              lease.deadline,
              lease.date.toISOString().slice(0, 10),
              () => this.usage.accountProviderCall(user.id, lease),
            );
            if (
              !calls.length ||
              calls.length > this.config.toolCalls ||
              (calls.length > 1 &&
                calls.some((call) => call.name === 'respond'))
            )
              throw new InvalidToolArguments();
            answer = { text: '', blocks: [] };
            for (const call of calls) {
              const result = await this.tools.run(
                user,
                call.name ?? '',
                call.args,
              );
              const text =
                result.replyKind === 'decline'
                  ? SCOPE_REPLY
                  : result.replyKind === 'urgent'
                    ? emergencyReply(this.config)
                    : result.replyKind === 'education'
                      ? educationReply(result.topic, result.text)
                      : result.replyKind === 'greeting'
                        ? 'Hello. I can help with health education and finding your way around CareFlow.'
                        : result.replyKind === 'clarify'
                          ? 'Tell me the healthcare topic, doctor, date, or appointment change you need help with.'
                          : result.text;
              answer.text += (answer.text ? '\n\n' : '') + text;
              answer.blocks.push(...result.blocks);
            }
          }
        }
      }
      if (Date.now() >= lease.deadline) throw new GeminiFailure('temporary');
      const messages = await this.conversations.save(
        user.id,
        conversationId,
        lease.id,
        lease.date,
        requestId,
        prompt,
        answer,
      );
      return { messages, usage: await this.usage.info(user.id) };
    } catch (error) {
      if (error instanceof GeminiFailure && error.kind === 'safety') {
        const messages = await this.conversations.save(
          user.id,
          conversationId,
          lease.id,
          lease.date,
          requestId,
          minimize(input),
          {
            text: 'I can help with general health information and clinic navigation. For individual or urgent medical concerns, contact a qualified clinician or emergency services.',
            blocks: [],
          },
        );
        return { messages, usage: await this.usage.info(user.id) };
      }
      if (
        error instanceof GeminiFailure ||
        error instanceof InvalidToolArguments
      ) {
        const explanations = {
          temporary:
            'CareAssist could not reach its reply service in time. Try again shortly.',
          quota:
            'CareAssist has reached its provider usage limit. Try again later.',
          credentials: 'CareAssist’s reply service is temporarily unavailable.',
          configuration:
            'CareAssist’s reply service is temporarily unavailable.',
          invalid:
            'CareAssist could not return a usable reply. You can retry or simplify the question.',
          safety: 'CareAssist could not answer this question safely.',
        };
        const kind = error instanceof GeminiFailure ? error.kind : 'invalid';
        throw new PublicHttpException(explanations[kind], 503);
      }
      throw error;
    } finally {
      // An unavailable database cannot release the row. The lease expires on its own.
      await this.usage.release(user.id, lease).catch(() => undefined);
    }
  }
}
