# AWS Emulator spike, 2026-12-15

Before anything was built on it, each group of AWS resources this project needs was applied to AWS Emulator with Terraform, one group at a time, and the result written down here. The spike decided the AWS provider version, the Lambda runtime and which resources stay out of the design.

## Set-up

| Thing | Version |
|---|---|
| AWS Emulator | 1.0.1241 (newest in the LTS stream that day), image built from the Dockerfile in the user guide, `--telemetry off` |
| Terraform | 1.17.3 (`hashicorp/terraform:1.17.3` image) |
| AWS provider | 6.75.0 |
| AWS CLI | 2.44.0 (`amazon/aws-cli:2.44.0` image) |

Terraform and the AWS CLI ran in containers that share the emulator's network namespace and mount only the emulator's per-run state folder (credentials, config, `ca.pem`) from a Docker volume. The provider block holds only `s3_use_path_style = true`; the endpoint, credentials, CA bundle and Region came from environment variables. TLS verification stayed on throughout. `aws sts get-caller-identity` answered account `000000000000` before the first apply.

## Results

| Group | Resources | Result |
|---|---|---|
| a | SQS queue with a dead-letter queue, DynamoDB table with TTL, EventBridge schedule rule | Pass. The queue took 25 s to create |
| b | IAM role and inline policy, zip Lambda function (`nodejs24.x`), SQS event source mapping with `ReportBatchItemFailures`, EventBridge target and permission | Pass. A message sent to the queue was written to the table by the function; the schedule fired and the function wrote an item; a message that was not JSON was reported as a batch item failure and stayed in flight for redrive |
| b, runtime | The same function on `nodejs26.x` | Pass (invoke 200, item written). **Chosen runtime: `nodejs26.x`** |
| c | `aws_s3_bucket` | **Fail**: `listing tags for S3 (Simple Storage) Bucket (spike-assets): operation error S3 Control: ListTagsForResource … Get "https://000000000000.127.0.0.1:9297/v20180820/tags/…": dial tcp: lookup 000000000000.127.0.0.1: no such host`. This is aws/aws-emulator#56: the provider reads bucket tags through S3 Control, whose host name always carries the account id. **S3 is removed from the design** (see below) |
| d | Lambda function URL | Pass: the URL is path-style on `127.0.0.1:9298` and answered 200 through the emulator's CA. Not used in the design |
| e | VPC, two subnets, security groups, ingress from the CloudFront origin-facing managed prefix list, ingress from a security group, egress rule | Pass |
| f | ECR repository (immutable tags, scan on push, lifecycle policy), ECS cluster, Fargate task definition (read-only root file system, numeric user, health check, `awslogs` non-blocking), service with `desired_count = 0` and the deployment circuit breaker | Pass |
| g | Internal application load balancer, `ip` target group, HTTP listener | Pass. The load balancer's DNS name is `127.0.0.1:9300` |
| h | CloudFront VPC origin for the internal load balancer, managed and custom cache policies, a custom response headers policy, a distribution with three behaviours | Pass. Its domain name is `127.0.0.1:9301`. A request to it answers 503, as does the load balancer: nothing runs behind them |
| WAF | Web ACL with `CLOUDFRONT` scope and a rate-based rule | Pass |
| Drift | `terraform plan` after the applies | "No changes" |
| i | `terraform destroy` | Pass: 36 resources destroyed in 95 s |

## What follows for the design

- **The hybrid holds.** Terraform for the whole stack applies; the serverless part executes; ECS, the load balancer and CloudFront are created but carry no traffic, as the emulator's documentation says ("there is no container image to run").
- **No S3.** Rather than pin the AWS provider below 6.23.0 or run a stub server for S3 Control, the design does without a bucket: static files are served by the app and cached by a CloudFront behaviour on the load-balancer origin, and logs go to CloudWatch Logs. The cost: static assets cannot be served through the emulated CloudFront edge (which reaches only origins inside the emulator, such as S3).
- **Lambda**: zip packages on `nodejs26.x`, the AWS SDK left to the runtime (not bundled), x86_64.
- **ECS**: `desired_count = 0` and `wait_for_steady_state = false` under the emulator, because no task can become healthy there (aws/aws-emulator#651).
- **CloudFront**: `wait_for_deployment = false` and the default certificate under the emulator; no ACM validation (aws/aws-emulator#526).
- Outputs such as the load balancer's and the distribution's names are loopback `host:port` values under the emulator; nothing parses them as AWS host names.
