output "table_name" {
  description = "Name of the DynamoDB table."
  value       = aws_dynamodb_table.this.name
}

output "table_arn" {
  description = "ARN of the DynamoDB table."
  value       = aws_dynamodb_table.this.arn
}

output "table_index_name" {
  description = "Name of the notice index."
  value       = local.index_name
}

output "queue_url" {
  description = "URL of the notice queue."
  value       = aws_sqs_queue.notices.url
}

output "queue_arn" {
  description = "ARN of the notice queue."
  value       = aws_sqs_queue.notices.arn
}

output "dead_letter_queue_url" {
  description = "URL of the dead-letter queue."
  value       = aws_sqs_queue.dead_letter.url
}

output "expire_function_name" {
  description = "Name of the expiry function (invoke it by hand to expire now)."
  value       = aws_lambda_function.this["expire"].function_name
}
