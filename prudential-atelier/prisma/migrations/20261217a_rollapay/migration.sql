-- Rolla Pay joins the payment gateways.
ALTER TYPE "PaymentGateway" ADD VALUE IF NOT EXISTS 'ROLLAPAY';
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'ROLLAPAY';
