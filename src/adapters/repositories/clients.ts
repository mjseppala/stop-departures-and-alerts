import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { SQSClient } from '@aws-sdk/client-sqs'

// Region, endpoint and credentials come from the environment (AWS_REGION, AWS_ENDPOINT_URL, ...), never from
// code. disableHostPrefix: AWS Emulator does not accept host-prefixed requests ("Point an SDK to the emulator").
export const createDynamoDbClient = (): DynamoDBClient => new DynamoDBClient({ disableHostPrefix: true })
export const createSqsClient = (): SQSClient => new SQSClient({ disableHostPrefix: true })
