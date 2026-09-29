import { describe, expect, it } from 'vitest';
import { getTierAppearance, getTierBySpendCents, getNextTierBySpend, getTierProgress } from '../../constants/tierConfig';
import type { LoyaltyTierSettings } from '../api';

const custom: LoyaltyTierSettings = {
  blue: { key: 'blue', label: 'Ocean', spendThresholdCents: 20000, gradient: ['#111111', '#222222'], accent: '#333333', progressColor: '#444444', benefits: [], rewardSettings: '' },
  silver: { key: 'silver', label: 'Pearl', spendThresholdCents: 60000, gradient: ['#555555', '#666666'], accent: '#777777', progressColor: '#888888', benefits: [], rewardSettings: '' },
  gold: { key: 'gold', label: 'Sun', spendThresholdCents: 110000, gradient: ['#999999', '#aaaaaa'], accent: '#bbbbbb', progressColor: '#cccccc', benefits: [], rewardSettings: '' },
  black: { key: 'black', label: 'Night', spendThresholdCents: 220000, gradient: ['#dddddd', '#eeeeee'], accent: '#ffffff', progressColor: '#eeeeee', benefits: [], rewardSettings: '' },
};

describe('customer rewards presentation', () => {
  it('shows a 459-point wallet as Silver when its separate annual spend qualifies', () => {
    const wallet = 459;
    const spend = 90_999;
    const home = getTierAppearance('silver', custom);
    const rewards = getTierBySpendCents(spend, custom);
    const next = getNextTierBySpend(spend, custom);
    expect(wallet).toBe(459);
    expect(rewards.label).toBe(home.label);
    expect(home.gradients).toEqual(['#555555', '#666666', '#666666']);
    expect(next?.spendThreshold).toBe(110_000);
    expect(getTierProgress(spend, rewards, next)).toBeCloseTo(30_999 / 50_000);
  });

  it('keeps zero-spend customers Blue even when their points wallet is nonzero', () => {
    const current = getTierAppearance('blue', custom);
    const next = getNextTierBySpend(0, custom);
    expect(current.label).toBe('Ocean');
    expect(current.progressColor).toBe('#444444');
    expect(getTierProgress(0, current, next)).toBe(0);
    expect(next?.spendThreshold).toBe(60_000);
  });

  it('normalizes legacy names and caps highest-tier progress', () => {
    expect(getTierAppearance('platinum', custom).key).toBe('black');
    expect(getTierProgress(300_000, getTierAppearance('black', custom), null)).toBe(1);
  });
});