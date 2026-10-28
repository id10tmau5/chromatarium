// =============================================================================
// Name:             suggest.rs
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      "Did you mean ...?" suggestions using edit distance.
//                   Reusable: color names here, setting keys in the config
//                   crate, and later tool names in the web app.
// Requirements:     Rust 1.85+ (edition 2024)
// Associated Files: names.rs, ../../chromatarium-config/src/path.rs
// SPDX-License-Identifier: MIT OR Apache-2.0
// =============================================================================

//! Typo suggestions.

/// Levenshtein edit distance between two strings (counted in characters):
/// how many single-character inserts, deletes or substitutions turn `a`
/// into `b`.
///
/// Uses the two-row dynamic-programming method, so memory is proportional
/// to the shorter word rather than the product of both lengths.
#[must_use]
pub fn edit_distance(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let mut previous: Vec<usize> = (0..=b.len()).collect();
    let mut current = vec![0; b.len() + 1];
    for (i, ca) in a.iter().enumerate() {
        current[0] = i + 1;
        for (j, cb) in b.iter().enumerate() {
            let substitution = previous[j] + usize::from(ca != cb);
            current[j + 1] = substitution.min(previous[j + 1] + 1).min(current[j] + 1);
        }
        std::mem::swap(&mut previous, &mut current);
    }
    previous[b.len()]
}

/// Returns the candidate closest to `input`, if it is close enough to be a
/// plausible typo.
///
/// "Close enough" scales with length: at most 1 edit for words of 4
/// characters or fewer, 2 for up to 8, and 3 beyond that. Ties go to the
/// first candidate, so pass candidates in a sensible order.
#[must_use]
pub fn closest_match<'a, I>(input: &str, candidates: I) -> Option<&'a str>
where
    I: IntoIterator<Item = &'a str>,
{
    let limit = match input.chars().count() {
        0 => return None,
        1..=4 => 1,
        5..=8 => 2,
        _ => 3,
    };
    candidates
        .into_iter()
        .map(|candidate| (edit_distance(input, candidate), candidate))
        .filter(|(distance, _)| *distance <= limit)
        .min_by_key(|(distance, _)| *distance)
        .map(|(_, candidate)| candidate)
}

#[cfg(test)]
mod tests {
    use super::{closest_match, edit_distance};

    #[test]
    fn distances() {
        assert_eq!(edit_distance("", ""), 0);
        assert_eq!(edit_distance("teal", "teal"), 0);
        assert_eq!(edit_distance("kitten", "sitting"), 3);
        assert_eq!(edit_distance("", "abc"), 3);
    }

    #[test]
    fn suggestions() {
        let names = ["rebeccapurple", "purple", "teal"];
        assert_eq!(closest_match("rebecapurple", names), Some("rebeccapurple"));
        assert_eq!(closest_match("teel", names), Some("teal"));
        assert_eq!(closest_match("xyzzy", names), None);
        assert_eq!(closest_match("", names), None);
    }
}
