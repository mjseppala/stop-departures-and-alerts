# Plan-level checks of modules/edge with a mocked AWS provider.
# TM-I-04: personalised and per-request responses are never cached; cookies are not in the ISR cache key.

# Computed ids and ARNs get fixed values already at plan time, so the assertions can compare them.
mock_provider "aws" {
  override_during = plan

  mock_resource "aws_cloudfront_cache_policy" {
    defaults = { id = "isr-cache-policy" }
  }
  mock_resource "aws_cloudfront_response_headers_policy" {
    defaults = { id = "security-headers-policy" }
  }
  mock_resource "aws_cloudfront_vpc_origin" {
    defaults = { id = "vo_0123456789abcdef" }
  }
  mock_resource "aws_wafv2_web_acl" {
    defaults = { arn = "arn:aws:wafv2:us-east-1:123456789012:global/webacl/sda/0123" }
  }
}

variables {
  name         = "sda"
  alb_arn      = "arn:aws:elasticloadbalancing:us-east-1:123456789012:loadbalancer/app/sda-web/0123456789abcdef"
  alb_dns_name = "internal-sda-web-123456789.us-east-1.elb.amazonaws.com"
}

run "tm_i_04_cache_behaviours" {
  command = plan

  module {
    source = "./modules/edge"
  }

  assert {
    condition     = aws_cloudfront_distribution.this.default_cache_behavior[0].viewer_protocol_policy == "redirect-to-https" && alltrue([for b in aws_cloudfront_distribution.this.ordered_cache_behavior : b.viewer_protocol_policy == "redirect-to-https"])
    error_message = "Every behaviour must redirect HTTP to HTTPS."
  }

  assert {
    condition     = aws_cloudfront_distribution.this.default_cache_behavior[0].cache_policy_id == "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" && aws_cloudfront_distribution.this.default_cache_behavior[0].origin_request_policy_id == "216adef6-5c7f-47e4-b989-5492eafa07d3"
    error_message = "The default behaviour (per-request pages, APIs, Server Actions) must be CachingDisabled with AllViewer."
  }

  assert {
    condition     = one([for b in aws_cloudfront_distribution.this.ordered_cache_behavior : b.cache_policy_id if b.path_pattern == "/stops/*/departures"]) == "4135ea2d-6df8-44a3-9df3-4b5a84be39ad"
    error_message = "The departures page is per request and must use CachingDisabled."
  }

  assert {
    condition     = index(aws_cloudfront_distribution.this.ordered_cache_behavior[*].path_pattern, "/stops/*/departures") < index(aws_cloudfront_distribution.this.ordered_cache_behavior[*].path_pattern, "/stops/*")
    error_message = "/stops/*/departures must come before /stops/* (first match wins)."
  }

  assert {
    condition     = alltrue([for b in aws_cloudfront_distribution.this.ordered_cache_behavior : b.cache_policy_id == aws_cloudfront_cache_policy.isr.id if contains(["/stops/*", "/routes/*"], b.path_pattern)])
    error_message = "Prerendered timetable pages must use the ISR cache policy."
  }

  assert {
    condition     = one([for b in aws_cloudfront_distribution.this.ordered_cache_behavior : b.cache_policy_id if b.path_pattern == "/_next/static/*"]) == "658327ea-f89d-4fab-a63d-7e88639e58f6"
    error_message = "Hashed static files must use CachingOptimized."
  }

  assert {
    condition     = aws_cloudfront_cache_policy.isr.parameters_in_cache_key_and_forwarded_to_origin[0].cookies_config[0].cookie_behavior == "none"
    error_message = "Cookies must not be in the ISR cache key."
  }

  assert {
    condition     = aws_cloudfront_cache_policy.isr.parameters_in_cache_key_and_forwarded_to_origin[0].query_strings_config[0].query_string_behavior == "all" && contains(aws_cloudfront_cache_policy.isr.parameters_in_cache_key_and_forwarded_to_origin[0].headers_config[0].headers[0].items, "rsc")
    error_message = "The ISR key must keep _rsc (all query strings) and the rsc header."
  }
}

run "custom_security_headers_and_waf" {
  command = plan

  module {
    source = "./modules/edge"
  }

  assert {
    condition     = aws_cloudfront_distribution.this.default_cache_behavior[0].response_headers_policy_id == aws_cloudfront_response_headers_policy.security.id && alltrue([for b in aws_cloudfront_distribution.this.ordered_cache_behavior : b.response_headers_policy_id == aws_cloudfront_response_headers_policy.security.id])
    error_message = "Every behaviour must use the custom response headers policy."
  }

  assert {
    condition     = aws_cloudfront_response_headers_policy.security.security_headers_config[0].strict_transport_security[0].include_subdomains == true && length(aws_cloudfront_response_headers_policy.security.security_headers_config[0].xss_protection) == 0
    error_message = "HSTS must include subdomains, and the obsolete X-XSS-Protection header must not be sent."
  }

  assert {
    condition     = aws_cloudfront_distribution.this.web_acl_id == aws_wafv2_web_acl.edge.arn && aws_wafv2_web_acl.edge.scope == "CLOUDFRONT"
    error_message = "The distribution must be attached to the CLOUDFRONT-scope web ACL."
  }

  assert {
    condition     = length([for r in aws_wafv2_web_acl.edge.rule : r if length(r.statement[0].rate_based_statement) > 0]) == 1
    error_message = "The web ACL must have a rate-based rule."
  }

  assert {
    condition     = length(aws_cloudfront_distribution.this.origin) == 1 && length(one(aws_cloudfront_distribution.this.origin).vpc_origin_config) == 1
    error_message = "The only origin is the VPC origin of the internal load balancer."
  }
}

run "a_certificate_outside_us_east_1_is_refused" {
  command = plan

  module {
    source = "./modules/edge"
  }

  variables {
    acm_certificate_arn = "arn:aws:acm:eu-north-1:123456789012:certificate/0b5f3e3e-0000-0000-0000-000000000000"
  }

  expect_failures = [var.acm_certificate_arn]
}
