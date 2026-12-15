data "aws_region" "current" {}

locals {
  container_name = "web"
  ecs_assume = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRole"
      Principal = { Service = "ecs-tasks.amazonaws.com" }
    }]
  })
}

resource "aws_ecs_cluster" "this" {
  name = var.name

  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

resource "aws_cloudwatch_log_group" "web" {
  name              = "/ecs/${var.name}"
  retention_in_days = var.log_retention_days
}

# Created without a value: Terraform never holds the secret. Fill both once, outside Terraform, with
# `aws secretsmanager put-secret-value` (32 random bytes each) before the first task starts.
resource "aws_secretsmanager_secret" "session" {
  name                    = "${var.name}/session-secret"
  description             = "SDA_SESSION_SECRET: signs session cookies and bearer tokens"
  recovery_window_in_days = 7
}

resource "aws_secretsmanager_secret" "revalidate" {
  name                    = "${var.name}/revalidate-secret"
  description             = "SDA_REVALIDATE_SECRET: shared secret of POST /api/v1/revalidate"
  recovery_window_in_days = 7
}

# Execution role: what ECS itself does for the task (pull the image, write logs, read the two secrets).
resource "aws_iam_role" "execution" {
  name               = "${var.name}-execution"
  assume_role_policy = local.ecs_assume
}

resource "aws_iam_role_policy" "execution" {
  name = "pull-log-secrets"
  role = aws_iam_role.execution.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "PullImage"
        Effect   = "Allow"
        Action   = ["ecr:BatchCheckLayerAvailability", "ecr:BatchGetImage", "ecr:GetDownloadUrlForLayer"]
        Resource = [var.ecr_repository_arn]
      },
      {
        # GetAuthorizationToken has no resource-level permissions in IAM; "*" is the only valid resource.
        Sid      = "RegistryLogin"
        Effect   = "Allow"
        Action   = ["ecr:GetAuthorizationToken"]
        Resource = ["*"]
      },
      {
        Sid      = "WriteLogs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = ["${aws_cloudwatch_log_group.web.arn}:*"]
      },
      {
        Sid      = "ReadSecrets"
        Effect   = "Allow"
        Action   = ["secretsmanager:GetSecretValue"]
        Resource = [aws_secretsmanager_secret.session.arn, aws_secretsmanager_secret.revalidate.arn]
      },
    ]
  })
}

# Task role: what the app may call. One table (and its index), one queue, its own log group.
resource "aws_iam_role" "task" {
  name               = "${var.name}-task"
  assume_role_policy = local.ecs_assume
}

resource "aws_iam_role_policy" "task" {
  name = "table-queue-logs"
  role = aws_iam_role.task.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "Table"
        Effect   = "Allow"
        Action   = ["dynamodb:GetItem", "dynamodb:PutItem", "dynamodb:DeleteItem", "dynamodb:Query"]
        Resource = [var.table_arn, "${var.table_arn}/index/${var.table_index_name}"]
      },
      {
        Sid      = "PublishNotices"
        Effect   = "Allow"
        Action   = ["sqs:SendMessage"]
        Resource = [var.queue_arn]
      },
      {
        Sid      = "Logs"
        Effect   = "Allow"
        Action   = ["logs:CreateLogStream", "logs:PutLogEvents"]
        Resource = ["${aws_cloudwatch_log_group.web.arn}:*"]
      },
    ]
  })
}

resource "aws_ecs_task_definition" "web" {
  family                   = var.name
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.cpu
  memory                   = var.memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.task.arn

  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64"
  }

  # Next.js writes its ISR and image cache here; everything else is read-only.
  volume {
    name = "next-cache"
  }

  volume {
    name = "tmp"
  }

  container_definitions = jsonencode([{
    name                   = local.container_name
    image                  = "${var.image_repository_url}@${var.image_digest}"
    essential              = true
    user                   = "1000:1000"
    readonlyRootFilesystem = true
    linuxParameters        = { capabilities = { drop = ["ALL"] } }
    portMappings           = [{ containerPort = var.container_port, protocol = "tcp" }]
    mountPoints = [
      { sourceVolume = "next-cache", containerPath = "/app/.next/cache", readOnly = false },
      { sourceVolume = "tmp", containerPath = "/tmp", readOnly = false },
    ]
    environment = [for k, v in merge(var.environment, {
      SDA_TABLE_NAME       = var.table_name
      SDA_NOTICE_QUEUE_URL = var.queue_url
      # Viewer -> CloudFront -> ALB: the client's address is the X-Forwarded-For entry CloudFront appended.
      SDA_TRUSTED_PROXY_HOPS = "2"
    }) : { name = k, value = v }]
    secrets = [
      { name = "SDA_SESSION_SECRET", valueFrom = aws_secretsmanager_secret.session.arn },
      { name = "SDA_REVALIDATE_SECRET", valueFrom = aws_secretsmanager_secret.revalidate.arn },
    ]
    # The image has no curl; the same check is the Dockerfile's HEALTHCHECK.
    healthCheck = {
      command     = ["CMD", "node", "-e", "fetch('http://127.0.0.1:${var.container_port}${var.health_check_path}').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
      interval    = 10
      timeout     = 5
      retries     = 3
      startPeriod = 20
    }
    stopTimeout = 30
    logConfiguration = {
      logDriver = "awslogs"
      options = {
        "awslogs-group"         = aws_cloudwatch_log_group.web.name
        "awslogs-region"        = data.aws_region.current.region
        "awslogs-stream-prefix" = local.container_name
        mode                    = "non-blocking"
        "max-buffer-size"       = "25m"
      }
    }
  }])
}

resource "aws_ecs_service" "web" {
  name                               = var.name
  cluster                            = aws_ecs_cluster.this.id
  task_definition                    = aws_ecs_task_definition.web.arn
  desired_count                      = var.desired_count
  launch_type                        = "FARGATE"
  deployment_minimum_healthy_percent = 100
  deployment_maximum_percent         = 200
  health_check_grace_period_seconds  = 30
  wait_for_steady_state              = var.wait_for_steady_state

  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }

  network_configuration {
    subnets          = var.private_subnet_ids
    security_groups  = [aws_security_group.task.id]
    assign_public_ip = false
  }

  load_balancer {
    target_group_arn = aws_lb_target_group.this.arn
    container_name   = local.container_name
    container_port   = var.container_port
  }

  depends_on = [aws_lb_listener.http]

  lifecycle {
    # Autoscaling (or an operator) owns the count after creation.
    ignore_changes = [desired_count]
  }
}
