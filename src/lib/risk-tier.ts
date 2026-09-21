import { TRUST_CONFIG } from "./trust-config.ts";

export type RiskTier = "LOW" | "MEDIUM" | "HIGH";

export function riskTierFor(pricePerDay: number, deposit: number): RiskTier {
  if (pricePerDay >= TRUST_CONFIG.risk.highDailyPrice || deposit >= TRUST_CONFIG.risk.highDeposit) {
    return "HIGH";
  }
  if (pricePerDay >= TRUST_CONFIG.risk.mediumDailyPrice || deposit >= TRUST_CONFIG.risk.mediumDeposit) {
    return "MEDIUM";
  }
  return "LOW";
}
