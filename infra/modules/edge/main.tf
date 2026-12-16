# CloudFront in front of the internal load balancer, through a VPC origin.
# Managed policy ids are AWS-wide constants ("Use managed cache policies", "Use managed origin request policies"
# in the CloudFront Developer Guide); AWS Emulator answers the same ids.
locals {
  origin_id                 = "alb"
  caching_disabled          = "4135ea2d-6df8-44a3-9df3-4b5a84be39ad" # Managed-CachingDisabled
  caching_optimized         = "658327ea-f89d-4fab-a63d-7e88639e58f6" # Managed-CachingOptimized
  all_viewer_origin_request = "216adef6-5c7f-47e4-b989-5492eafa07d3" # Managed-AllViewer: forwards Host for the Server Action Origin check

  # Order matters: CloudFront takes the first pattern that matches, so the per-request departures page
  # comes before /stops/*.
  behaviours = [
    { path = "/_next/static/*", cache_policy = local.caching_optimized, origin_request = null },
    { path = "/stops/*/departures", cache_policy = local.caching_disabled, origin_request = local.all_viewer_origin_request },
    { path = "/stops/*", cache_policy = aws_cloudfront_cache_policy.isr.id, origin_request = null },
    { path = "/routes/*", cache_policy = aws_cloudfront_cache_policy.isr.id, origin_request = null },
  ]
}

resource "aws_cloudfront_vpc_origin" "alb" {
  vpc_origin_endpoint_config {
    name                   = var.name
    arn                    = var.alb_arn
    http_port              = 80
    https_port             = 443
    origin_protocol_policy = "http-only"

    origin_ssl_protocols {
      items    = ["TLSv1.2"]
      quantity = 1
    }
  }
}

# TM-I-04: prerendered timetable pages (ISR). The origin's Cache-Control decides the lifetime. The key holds
# every query string (Next.js's _rsc) and the RSC request headers, and no cookie, so one visitor's cookies
# never split or personalise the shared copy.
resource "aws_cloudfront_cache_policy" "isr" {
  name        = "${var.name}-isr"
  comment     = "ISR pages: origin Cache-Control, _rsc and RSC headers in the key, no cookies"
  min_ttl     = 0
  default_ttl = 0
  max_ttl     = 31536000

  parameters_in_cache_key_and_forwarded_to_origin {
    enable_accept_encoding_gzip   = true
    enable_accept_encoding_brotli = true

    cookies_config {
      cookie_behavior = "none"
    }

    headers_config {
      header_behavior = "whitelist"
      headers {
        items = ["rsc", "next-router-prefetch", "next-router-state-tree", "next-url"]
      }
    }

    query_strings_config {
      query_string_behavior = "all"
    }
  }
}

# Custom rather than the managed SecurityHeadersPolicy, which sends X-XSS-Protection and HSTS without
# includeSubDomains. Content-Security-Policy is set by the app itself (one static policy from next.config.ts; threat model, section 9).
resource "aws_cloudfront_response_headers_policy" "security" {
  name    = "${var.name}-security-headers"
  comment = "HSTS, nosniff, frame DENY, strict referrer"

  security_headers_config {
    content_type_options {
      override = true
    }

    frame_options {
      frame_option = "DENY"
      override     = true
    }

    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }

    strict_transport_security {
      access_control_max_age_sec = 63072000
      include_subdomains         = true
      preload                    = false
      override                   = true
    }
  }
}

resource "aws_wafv2_web_acl" "edge" {
  name        = var.name
  description = "Edge rate limit per client address"
  scope       = "CLOUDFRONT"

  default_action {
    allow {}
  }

  rule {
    name     = "rate-per-ip"
    priority = 1

    action {
      block {}
    }

    statement {
      rate_based_statement {
        limit              = var.rate_limit_per_5_minutes
        aggregate_key_type = "IP"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "${var.name}-rate-per-ip"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = var.name
    sampled_requests_enabled   = true
  }
}

resource "aws_cloudfront_distribution" "this" {
  enabled             = true
  comment             = var.name
  http_version        = "http2and3"
  is_ipv6_enabled     = true
  price_class         = var.price_class
  aliases             = var.aliases
  web_acl_id          = aws_wafv2_web_acl.edge.arn
  wait_for_deployment = var.wait_for_deployment

  origin {
    origin_id   = local.origin_id
    domain_name = var.alb_dns_name

    vpc_origin_config {
      vpc_origin_id = aws_cloudfront_vpc_origin.alb.id
    }
  }

  # Pages rendered per request, tRPC, REST and Server Actions: never cached, every method, viewer Host forwarded.
  default_cache_behavior {
    target_origin_id           = local.origin_id
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD", "OPTIONS", "PUT", "POST", "PATCH", "DELETE"]
    cached_methods             = ["GET", "HEAD"]
    cache_policy_id            = local.caching_disabled
    origin_request_policy_id   = local.all_viewer_origin_request
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
    compress                   = true
  }

  dynamic "ordered_cache_behavior" {
    for_each = local.behaviours
    content {
      path_pattern               = ordered_cache_behavior.value.path
      target_origin_id           = local.origin_id
      viewer_protocol_policy     = "redirect-to-https"
      allowed_methods            = ["GET", "HEAD"]
      cached_methods             = ["GET", "HEAD"]
      cache_policy_id            = ordered_cache_behavior.value.cache_policy
      origin_request_policy_id   = ordered_cache_behavior.value.origin_request
      response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id
      compress                   = true
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  # Without a custom domain the *.cloudfront.net certificate is used, and CloudFront then fixes the minimum
  # protocol itself; with one, TLS 1.2 (2021 ciphers) is the floor.
  viewer_certificate {
    cloudfront_default_certificate = var.acm_certificate_arn == null
    acm_certificate_arn            = var.acm_certificate_arn
    ssl_support_method             = var.acm_certificate_arn == null ? null : "sni-only"
    minimum_protocol_version       = var.acm_certificate_arn == null ? "TLSv1" : "TLSv1.2_2021"
  }
}
