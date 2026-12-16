terraform {
  required_version = "1.17.3"

  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "6.75.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "2.8.1"
    }
  }

  # Never applied by this repository. Bucket, key and Region are given at init time:
  # terraform init -backend-config="bucket=<state bucket>" -backend-config="key=sda/terraform.tfstate" -backend-config="region=us-east-1"
  backend "s3" {
    use_lockfile = true
    encrypt      = true
  }
}

provider "aws" {
  region              = "us-east-1" # CloudFront's certificate and web ACL must be in us-east-1; one Region keeps it simple
  allowed_account_ids = [var.aws_account_id]

  default_tags {
    tags = var.tags
  }
}
