output "alb_arn" {
  description = "ARN of the internal load balancer (the CloudFront VPC origin points at it)."
  value       = aws_lb.this.arn
}

output "alb_dns_name" {
  description = "DNS name of the internal load balancer (a loopback host:port under the emulator)."
  value       = aws_lb.this.dns_name
}

output "ecs_service_name" {
  description = "Name of the ECS service."
  value       = aws_ecs_service.web.name
}

output "ecs_service_arn" {
  description = "ARN of the ECS service (the deploy role may update only this one)."
  value       = aws_ecs_service.web.id
}

output "task_definition_arn" {
  description = "ARN of the current task definition revision."
  value       = aws_ecs_task_definition.web.arn
}

output "task_role_arns" {
  description = "Execution role and task role ARNs (the deploy role may pass only these)."
  value       = [aws_iam_role.execution.arn, aws_iam_role.task.arn]
}
