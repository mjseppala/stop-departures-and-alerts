output "deploy_role_arn" {
  description = "ARN of the deploy role (a repository variable in GitHub, never a secret)."
  value       = aws_iam_role.deploy.arn
}
