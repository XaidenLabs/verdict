use anchor_lang::prelude::*;

use crate::errors::VerdictError;
use crate::state::Comparator;

/// Rescale a Pyth fixed-point value (`value * 10^from_expo`) to a different
/// exponent, so a price at one exponent can be compared against a threshold
/// stored at another (docs/04-protocol-spec.md "exponent rescaling").
pub fn rescale(value: i64, from_expo: i32, to_expo: i32) -> Result<i64> {
    if from_expo == to_expo {
        return Ok(value);
    }
    let diff = (from_expo - to_expo) as i32;
    let value = value as i128;
    let scaled = if diff > 0 {
        value
            .checked_mul(10i128.pow(diff as u32))
            .ok_or(VerdictError::MathOverflow)?
    } else {
        value / 10i128.pow((-diff) as u32)
    };
    i64::try_from(scaled).map_err(|_| VerdictError::MathOverflow.into())
}

/// `comparator` describes the YES condition, e.g. `Gt` means "price > threshold
/// is YES". Ties go against the comparator literally: `Gt`/`Lt` treat equality
/// as NO, `Gte`/`Lte` treat it as YES (docs/04).
pub fn compare(price: i64, comparator: Comparator, threshold: i64) -> bool {
    match comparator {
        Comparator::Gt => price > threshold,
        Comparator::Gte => price >= threshold,
        Comparator::Lt => price < threshold,
        Comparator::Lte => price <= threshold,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rescale_same_expo_is_identity() {
        assert_eq!(rescale(12345, -8, -8).unwrap(), 12345);
    }

    #[test]
    fn rescale_to_coarser_expo_divides() {
        // 123_456_789 at expo -8 ($1.23456789) rescaled to expo -2 ($1.23).
        assert_eq!(rescale(123_456_789, -8, -2).unwrap(), 123);
    }

    #[test]
    fn rescale_to_finer_expo_multiplies() {
        // 123 at expo -2 ($1.23) rescaled to expo -8.
        assert_eq!(rescale(123, -2, -8).unwrap(), 123_000_000);
    }

    #[test]
    fn comparator_ties() {
        assert!(!compare(100, Comparator::Gt, 100));
        assert!(compare(100, Comparator::Gte, 100));
        assert!(!compare(100, Comparator::Lt, 100));
        assert!(compare(100, Comparator::Lte, 100));
    }
}
