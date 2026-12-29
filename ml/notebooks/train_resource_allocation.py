"""Register the resource_allocation rule-based index."""

from features import register_rule_index


def main() -> None:
    register_rule_index(
        "resource_allocation",
        "Rule-based index of resource need from textbooks, staffing, attendance, and school facilities.",
        "resource_need_index",
    )


if __name__ == "__main__":
    main()
