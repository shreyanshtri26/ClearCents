terraform {
  backend "s3" {
    bucket              = "clearcents-terraform-state-533951097801-us-east-1"
    key                 = "clearcents/dev/terraform.tfstate"
    region              = "us-east-1"
    encrypt             = true
    use_lockfile        = true
    allowed_account_ids = ["533951097801"]
  }
}