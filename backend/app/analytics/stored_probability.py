"""
Probabilities as ``model_prediction`` and ``simulated_bet`` can store them (pure, no I/O).

``model_prediction.fair_decimal`` is generated as ``1 / model_prob`` in a NUMERIC(8, 4) column, which only holds values
below 10,000. A probability of 0.0001 already overflows it, and the failed INSERT discards the whole transaction.
"""
from decimal import Decimal
import math

MIN_STORED_PROBABILITY = 0.00011  # the smallest 5-decimal probability whose inverse (9,090.9) fits
MAX_STORED_PROBABILITY = 1.0 - 1e-5


def storable_probability(value: float) -> Decimal:
    """``value`` with 5 decimals, clamped to the range whose fair price fits its column. NaN has no storable value: ValueError."""
    if math.isnan(value):
        raise ValueError("a probability that is not a number cannot be stored")
    return Decimal(f"{min(max(value, MIN_STORED_PROBABILITY), MAX_STORED_PROBABILITY):.5f}")
