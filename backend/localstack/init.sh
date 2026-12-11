#!/bin/sh
# Creates the payment events queue with its dead-letter queue, and the images bucket.
set -e
awslocal sqs create-queue --queue-name payment-events-dlq
DLQ_ARN=$(awslocal sqs get-queue-attributes --queue-url http://localhost:4566/000000000000/payment-events-dlq --attribute-names QueueArn --query 'Attributes.QueueArn' --output text)
awslocal sqs create-queue --queue-name payment-events \
  --attributes "{\"RedrivePolicy\":\"{\\\"deadLetterTargetArn\\\":\\\"$DLQ_ARN\\\",\\\"maxReceiveCount\\\":\\\"5\\\"}\"}"
awslocal s3 mb s3://product-images
awslocal s3api put-bucket-policy --bucket product-images --policy '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":"*","Action":"s3:GetObject","Resource":"arn:aws:s3:::product-images/*"}]}'
