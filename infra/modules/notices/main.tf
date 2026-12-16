# The notice path: app → SQS queue → function "notices" → DynamoDB; an EventBridge schedule runs the function
# "notices-expire", which deletes notices that have ended. A message that fails three times lands in the
# dead-letter queue, and an alarm fires on its depth.

locals {
  index_name = "gsi1"
  index_arn  = "${aws_dynamodb_table.this.arn}/index/${local.index_name}"

  # TM-E-03: one role per function, actions listed, resources by ARN.
  functions = {
    ingest = {
      name    = var.name
      package = var.ingest_package
      statements = [
        { Sid = "WriteNotices", Action = ["dynamodb:PutItem"], Resource = [aws_dynamodb_table.this.arn] },
        { Sid = "ConsumeQueue", Action = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:GetQueueAttributes"], Resource = [aws_sqs_queue.notices.arn] },
      ]
    }
    expire = {
      name    = "${var.name}-expire"
      package = var.expire_package
      statements = [
        { Sid = "FindNotices", Action = ["dynamodb:Query"], Resource = [local.index_arn] },
        { Sid = "DeleteEnded", Action = ["dynamodb:DeleteItem"], Resource = [aws_dynamodb_table.this.arn] },
      ]
    }
  }
}

resource "aws_sqs_queue" "dead_letter" {
  name                      = "${var.name}-dlq"
  message_retention_seconds = 1209600
  sqs_managed_sse_enabled   = true
}

resource "aws_sqs_queue" "notices" {
  name                       = var.name
  visibility_timeout_seconds = 6 * var.function_timeout_seconds # AWS: at least six times the function timeout
  message_retention_seconds  = 345600
  max_message_size           = 16384
  sqs_managed_sse_enabled    = true
  redrive_policy = jsonencode({
    deadLetterTargetArn = aws_sqs_queue.dead_letter.arn
    maxReceiveCount     = 3
  })
}

resource "aws_cloudwatch_metric_alarm" "dead_letters" {
  alarm_name          = "${var.name}-dead-letters"
  alarm_description   = "Notice messages failed three times and wait in the dead-letter queue"
  namespace           = "AWS/SQS"
  metric_name         = "ApproximateNumberOfMessagesVisible"
  dimensions          = { QueueName = aws_sqs_queue.dead_letter.name }
  statistic           = "Maximum"
  period              = 60
  evaluation_periods  = 1
  comparison_operator = "GreaterThanThreshold"
  threshold           = 0
  treat_missing_data  = "notBreaching"
  alarm_actions       = var.alarm_actions
}

# Single table: favourites (pk USER#<userId>, sk FAV#<stopId>) and notices (pk NOTICE#<id>, sk NOTICE, listed
# newest first through gsi1: gsi1pk NOTICES, gsi1sk <publishedAt, 15 digits>#<id>). TTL removes a notice one
# day after it ends, should the expiry function miss it.
resource "aws_dynamodb_table" "this" {
  name         = var.table_name
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "pk"
  range_key    = "sk"

  attribute {
    name = "pk"
    type = "S"
  }

  attribute {
    name = "sk"
    type = "S"
  }

  attribute {
    name = "gsi1pk"
    type = "S"
  }

  attribute {
    name = "gsi1sk"
    type = "S"
  }

  global_secondary_index {
    name = local.index_name
    key_schema {
      attribute_name = "gsi1pk"
      key_type       = "HASH"
    }
    key_schema {
      attribute_name = "gsi1sk"
      key_type       = "RANGE"
    }
    projection_type = "ALL"
  }

  ttl {
    attribute_name = "expiresAt"
    enabled        = true
  }

  point_in_time_recovery {
    enabled = true
  }

  server_side_encryption {
    enabled = true
  }
}

resource "aws_iam_role" "function" {
  for_each = local.functions
  name     = "${each.value.name}-function"
  assume_role_policy = jsonencode({
    Version   = "2012-10-17"
    Statement = [{ Effect = "Allow", Action = "sts:AssumeRole", Principal = { Service = "lambda.amazonaws.com" } }]
  })
}

resource "aws_cloudwatch_log_group" "function" {
  for_each          = local.functions
  name              = "/aws/lambda/${each.value.name}"
  retention_in_days = var.log_retention_days
}

resource "aws_iam_role_policy" "function" {
  for_each = local.functions
  name     = "least-privilege"
  role     = aws_iam_role.function[each.key].id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = concat(
      [for s in each.value.statements : merge(s, { Effect = "Allow" })],
      [
        { Sid = "WriteLogs", Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents"], Resource = ["${aws_cloudwatch_log_group.function[each.key].arn}:*"] },
        # X-Ray has no resource-level permissions; "*" is the only valid resource for these two actions.
        { Sid = "Tracing", Effect = "Allow", Action = ["xray:PutTraceSegments", "xray:PutTelemetryRecords"], Resource = ["*"] },
      ],
    )
  })
}

resource "aws_lambda_function" "this" {
  for_each         = local.functions
  function_name    = each.value.name
  role             = aws_iam_role.function[each.key].arn
  runtime          = "nodejs26.x"
  architectures    = ["x86_64"]
  handler          = "index.handler"
  filename         = each.value.package.file
  source_code_hash = each.value.package.sha256
  timeout          = var.function_timeout_seconds
  memory_size      = 256

  environment {
    variables = {
      TABLE_NAME   = aws_dynamodb_table.this.name
      INDEX_NAME   = local.index_name
      KNOWN_ROUTES = join(",", var.known_routes)
    }
  }

  logging_config {
    log_format = "JSON"
    log_group  = aws_cloudwatch_log_group.function[each.key].name
  }

  tracing_config {
    mode = var.tracing_mode
  }

  depends_on = [aws_iam_role_policy.function]
}

resource "aws_lambda_event_source_mapping" "notices" {
  event_source_arn        = aws_sqs_queue.notices.arn
  function_name           = aws_lambda_function.this["ingest"].arn
  batch_size              = 10
  function_response_types = ["ReportBatchItemFailures"]
}

resource "aws_cloudwatch_event_rule" "expire" {
  name                = "${var.name}-expire"
  description         = "Deletes notices whose end time has passed"
  schedule_expression = var.expiry_schedule
}

resource "aws_cloudwatch_event_target" "expire" {
  rule = aws_cloudwatch_event_rule.expire.name
  arn  = aws_lambda_function.this["expire"].arn
}

resource "aws_lambda_permission" "expire" {
  statement_id  = "AllowEventBridgeSchedule"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.this["expire"].function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.expire.arn
}
