import { SendMessageCommand, type SQSClient } from '@aws-sdk/client-sqs'
import type { NoticeQueue } from '../../application/ports'
import type { Notice } from '../../domain/notice'

/** Hands a notice to the notice function (functions/notices/handler.ts), which validates it again and writes it once. */
export class SqsNoticeQueue implements NoticeQueue {
  constructor(
    private readonly sqs: SQSClient,
    private readonly queueUrl: string,
  ) {}

  async enqueue(notice: Notice): Promise<void> {
    await this.sqs.send(new SendMessageCommand({ QueueUrl: this.queueUrl, MessageBody: JSON.stringify(notice) }))
  }
}
