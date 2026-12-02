use anchor_lang::prelude::*;

/// docs/04-protocol-spec.md "Error enum (start with)" — declared up front so
/// each instruction added later doesn't need its own error enum.
#[error_code]
pub enum VerdictError {
    InvalidEndTs,
    InvalidName,
    InvalidPriceRules,
    WrongMarketKind,
    NotExpired,
    WrongStatus,
    WindowOpen,
    WindowClosed,
    UnverifiedPrice,
    FeedMismatch,
    PublishTimeOutOfRange,
    ConfidenceTooWide,
    NotEarlier,
    BondTooSmall,
    SelfDispute,
    JurorNotApproved,
    StakeTooLow,
    ConflictedJuror,
    AlreadyCommitted,
    CommitmentMismatch,
    NothingToClaim,
    MathOverflow,
    InvalidConfigParams,
    AlreadyRevealed,
    Unauthorized,
}
