import type { FavouriteRepository, NoticeQueue, NoticeRepository } from '../application/ports'
import { createDynamoDbClient, createSqsClient } from '../adapters/repositories/clients'
import { DynamoDbFavouriteRepository } from '../adapters/repositories/dynamodb-favourites'
import { DynamoDbNoticeRepository } from '../adapters/repositories/dynamodb-notices'
import { SqsNoticeQueue } from '../adapters/repositories/sqs-notice-queue'
import type { Config } from './config'

/** The DynamoDB favourites and notices repositories and the SQS queue. Clients connect on first use, not here. */
export function buildStores(config: Config): { favourites: FavouriteRepository; notices: NoticeRepository; queue: NoticeQueue } {
  const db = createDynamoDbClient()
  return {
    favourites: new DynamoDbFavouriteRepository(db, config.SDA_TABLE_NAME),
    notices: new DynamoDbNoticeRepository(db, config.SDA_TABLE_NAME),
    queue: new SqsNoticeQueue(createSqsClient(), config.SDA_NOTICE_QUEUE_URL),
  }
}
