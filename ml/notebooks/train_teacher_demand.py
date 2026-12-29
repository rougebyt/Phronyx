"""Register the teacher_demand_forecast rule-based index."""

from features import register_rule_index


def main() -> None:
    register_rule_index(
        "teacher_demand_forecast",
        "Rule-based index of teacher shortage from students per teacher and the share of qualified teachers.",
        "teacher_shortage_index",
    )


if __name__ == "__main__":
    main()
