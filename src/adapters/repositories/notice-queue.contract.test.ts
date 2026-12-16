import { describe, expect, it } from 'vitest'
import { GetQueueAttributesCommand } from '@aws-sdk/client-sqs'
import type { NoticeQueue, NoticeRepository } from '../../application/ports'
import { createDynamoDbClient, createSqsClient } from './clients'
import { aNotice, eventually, HOUR, integration, integrationSetting, testEpoch, uniqueId } from './contract-support'
import { DynamoDbNoticeRepository } from './dynamodb-notices'
import { InMemoryNoticeStore } from './in-memory-notices'
import { SqsNoticeQueue } from './sqs-notice-queue'

interface Fixture {
  readonly queue: NoticeQueue
  readonly repo: NoticeRepository
  /** Resolves once every message handed over so far has been processed. */
  settle(): Promise<void>
}

const TIMEOUT = 60_000

// Against the emulator this runs the whole asynchronous path: SQS → notice function (Lambda) → DynamoDB.
function noticeQueueContract(make: () => Fixture) {
  it(
    'an enqueued notice becomes readable',
    async () => {
      const { queue, repo } = make()
      const t = testEpoch()
      const notice = aNotice({ id: uniqueId('queued'), startsAt: t, endsAt: t + HOUR, publishedAt: t })
      await queue.enqueue(notice)
      expect(await eventually(() => repo.get(notice.id))).toEqual(notice)
    },
    TIMEOUT,
  )

  it(
    'TM-T-02: the same notice enqueued twice is stored once, and the first version stays',
    async () => {
      const { queue, repo, settle } = make()
      const t = testEpoch()
      const notice = aNotice({ id: uniqueId('twice'), startsAt: t, endsAt: t + HOUR, publishedAt: t })
      await queue.enqueue(notice)
      await eventually(() => repo.get(notice.id))
      await queue.enqueue({ ...notice, headline: 'A second version' })
      await settle()
      expect(await repo.get(notice.id)).toEqual(notice)
    },
    TIMEOUT,
  )
}

describe('NoticeQueue contract: in-memory fake', () => {
  noticeQueueContract(() => {
    const store = new InMemoryNoticeStore()
    return { queue: store, repo: store, settle: async () => {} }
  })
})

if (integration) {
  describe('NoticeQueue contract: SQS adapter and the notice function on AWS Emulator', () => {
    noticeQueueContract(() => {
      const sqs = createSqsClient()
      const queueUrl = integrationSetting('SDA_NOTICE_QUEUE_URL')
      return {
        queue: new SqsNoticeQueue(sqs, queueUrl),
        repo: new DynamoDbNoticeRepository(createDynamoDbClient(), integrationSetting('SDA_TABLE_NAME')),
        // Waits until every message sent so far has been received by the function, then gives the batch a
        // moment to finish. shortcut: in-flight messages of other tests (or a poison message waiting for its
        // redrive) make "queue empty" unusable, and the dev image has no CloudWatch Logs client to wait for the
        // function's "notice.duplicate" line; upgrade to that if the grace ever proves too short.
        settle: async () => {
          await eventually(async () => {
            const { Attributes: a = {} } = await sqs.send(new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ['ApproximateNumberOfMessages'] }))
            return a.ApproximateNumberOfMessages === '0' ? true : null
          })
          await new Promise((resolve) => setTimeout(resolve, 2_000))
        },
      }
    })
  })
}
