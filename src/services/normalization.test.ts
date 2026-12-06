import { describe, it, expect } from 'vitest';
import { normalizeIngredient } from './ruleEngine';

describe('normalizeIngredient', () => {
    it('matches exact ingredient names', () => {
        expect(normalizeIngredient('Sugar').canonical).toBe('Sugar');
    });

    it('matches known synonyms', () => {
        expect(normalizeIngredient('baking soda').canonical).toBe('Sodium Bicarbonate');
    });

    it('matches additive codes', () => {
        expect(normalizeIngredient('INS 621').canonical).toBe('Monosodium Glutamate');
    });

    it('matches ingredients with extra text', () => {
        expect(normalizeIngredient('Contains Wheat Flour 20%').canonical).toBe('Wheat Flour');
    });

    it('does not match partial words incorrectly', () => {
        expect(normalizeIngredient('unsugared').isMatched).toBe(false);
    });

    it('returns unknown for unrecognized ingredients', () => {
        expect(normalizeIngredient('Dragon Fruit').isMatched).toBe(false);
    });
});