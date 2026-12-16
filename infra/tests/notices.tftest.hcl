# Plan-level checks of modules/notices with a mocked AWS provider.
# TM-T-02: failed messages go to a dead-letter queue (with an alarm), batches report item failures.
# TM-E-03: one role per function, scoped to the one table and the one queue; no wildcard except X-Ray's.

# Computed ids and ARNs get fixed values already at plan time, so the assertions can compare them.
mock_provider "aws" {
  override_during = plan

  mock_resource "aws_sqs_queue" {
    defaults = { arn = "arn:aws:sqs:us-east-1:123456789012:sda-notices" }
  }
  mock_resource "aws_dynamodb_table" {
    defaults = { arn = "arn:aws:dynamodb:us-east-1:123456789012:table/sda-app" }
  }
  mock_resource "aws_cloudwatch_log_group" {
    defaults = { arn = "arn:aws:logs:us-east-1:123456789012:log-group:/aws/lambda/sda-notices" }
  }
}

override_resource {
  target          = aws_sqs_queue.dead_letter
  override_during = plan
  values          = { arn = "arn:aws:sqs:us-east-1:123456789012:sda-notices-dlq" }
}

variables {
  name         = "sda-notices"
  known_routes = ["HSL:1004", "HSL:1009"]
  ingest_package = {
    file   = "notices.zip"
    sha256 = "47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU="
  }
  expire_package = {
    file   = "expire.zip"
    sha256 = "47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU="
  }
}

run "table_is_encrypted_recoverable_and_expiring" {
  command = plan

  module {
    source = "./modules/notices"
  }

  assert {
    condition     = aws_dynamodb_table.this.server_side_encryption[0].enabled == true
    error_message = "The table must be encrypted at rest."
  }

  assert {
    condition     = aws_dynamodb_table.this.point_in_time_recovery[0].enabled == true
    error_message = "Point-in-time recovery must be on."
  }

  assert {
    condition     = aws_dynamodb_table.this.ttl[0].attribute_name == "expiresAt" && aws_dynamodb_table.this.ttl[0].enabled
    error_message = "TTL must be on for expiresAt."
  }

  assert {
    condition     = aws_dynamodb_table.this.billing_mode == "PAY_PER_REQUEST" && one(aws_dynamodb_table.this.global_secondary_index).name == "gsi1"
    error_message = "On-demand table with the notice index gsi1."
  }
}

run "tm_t_02_dead_letter_queue_alarm_and_partial_batches" {
  command = plan

  module {
    source = "./modules/notices"
  }

  assert {
    condition     = jsondecode(aws_sqs_queue.notices.redrive_policy).maxReceiveCount == 3 && jsondecode(aws_sqs_queue.notices.redrive_policy).deadLetterTargetArn == aws_sqs_queue.dead_letter.arn
    error_message = "The notice queue must redrive to the dead-letter queue after three receives."
  }

  assert {
    condition     = aws_sqs_queue.notices.sqs_managed_sse_enabled && aws_sqs_queue.dead_letter.sqs_managed_sse_enabled
    error_message = "Both queues must be encrypted at rest."
  }

  assert {
    condition     = aws_cloudwatch_metric_alarm.dead_letters.dimensions.QueueName == aws_sqs_queue.dead_letter.name && aws_cloudwatch_metric_alarm.dead_letters.threshold == 0
    error_message = "An alarm must fire on any message in the dead-letter queue."
  }

  assert {
    condition     = contains(aws_lambda_event_source_mapping.notices.function_response_types, "ReportBatchItemFailures")
    error_message = "The queue mapping must report batch item failures."
  }

  assert {
    condition     = aws_sqs_queue.notices.visibility_timeout_seconds >= 6 * aws_lambda_function.this["ingest"].timeout
    error_message = "Visibility timeout must be at least six times the function timeout."
  }

  assert {
    condition     = alltrue([for f in aws_lambda_function.this : f.runtime == "nodejs26.x" && f.logging_config[0].log_format == "JSON" && f.tracing_config[0].mode == "Active"])
    error_message = "Functions run nodejs26.x with JSON logs and active tracing."
  }
}

run "tm_e_03_function_roles_are_scoped" {
  command = plan

  module {
    source = "./modules/notices"
  }

  assert {
    condition     = aws_iam_role.function["ingest"].name != aws_iam_role.function["expire"].name
    error_message = "Each function must have its own role."
  }

  assert {
    condition     = alltrue([for p in aws_iam_role_policy.function : alltrue([for s in jsondecode(p.policy).Statement : alltrue([for a in s.Action : !strcontains(a, "*")])])])
    error_message = "No IAM action may contain a wildcard."
  }

  assert {
    # X-Ray's two write actions have no resource-level permissions; nothing else may use Resource "*".
    condition = alltrue([for p in aws_iam_role_policy.function : alltrue([for s in jsondecode(p.policy).Statement :
    !contains(s.Resource, "*") || toset(s.Action) == toset(["xray:PutTraceSegments", "xray:PutTelemetryRecords"])])])
    error_message = "Resource \"*\" is allowed only for the X-Ray write actions."
  }

  assert {
    condition     = flatten([for s in jsondecode(aws_iam_role_policy.function["ingest"].policy).Statement : s.Resource if contains(s.Action, "dynamodb:PutItem")]) == [aws_dynamodb_table.this.arn]
    error_message = "The ingest function may write only to the one table."
  }

  assert {
    condition     = flatten([for s in jsondecode(aws_iam_role_policy.function["ingest"].policy).Statement : s.Resource if contains(s.Action, "sqs:ReceiveMessage")]) == [aws_sqs_queue.notices.arn]
    error_message = "The ingest function may consume only the one queue."
  }

  assert {
    condition     = length([for s in jsondecode(aws_iam_role_policy.function["expire"].policy).Statement : s if anytrue([for a in s.Action : startswith(a, "sqs:")])]) == 0
    error_message = "The expiry function has no queue permissions."
  }
}

run "an_empty_route_list_is_refused" {
  command = plan

  module {
    source = "./modules/notices"
  }

  variables {
    known_routes = []
  }

  expect_failures = [var.known_routes]
}
