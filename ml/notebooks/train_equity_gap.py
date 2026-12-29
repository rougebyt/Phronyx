"""Register the equity_gap_analyzer rule-based index."""

from features import register_rule_index


def main() -> None:
    register_rule_index(
        "equity_gap_analyzer",
        "Rule-based index of student disadvantage from distance, attendance, exam results, and school facilities.",
        "equity_gap_index",
    )


if __name__ == "__main__":
    main()
