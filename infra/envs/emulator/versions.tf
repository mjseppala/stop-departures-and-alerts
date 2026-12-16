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

  # Fresh local state per emulator run: the emulator keeps everything in memory, so a state file must never
  # outlive it. demo.sh passes -backend-config=path=/state/terraform.tfstate.
  backend "local" {}
}

# Endpoint, credentials, CA bundle and Region come from the environment (compose.yaml, x-emulator-env); this
# block holds nothing emulator-specific.
provider "aws" {
  default_tags {
    tags = var.tags
  }
}
