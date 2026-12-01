"""What the assistant can look up: a few of the store's own reports, each one read-only.

The assistant never sees the database. It asks for a report by name, the server runs our usual
services for the logged-in person's store and gives back the result as a short JSON text. That is
why it can't make up a number: every number comes from here.

Each person gets only the reports their role may open in the app, and the check is made again
when a report runs, so a name the model invents or guesses still gets nothing it shouldn't.
"""

import json
from collections.abc import Callable
from dataclasses import dataclass
from datetime import date
from decimal import Decimal
from typing import Any

from sqlalchemy.orm import Session

from app.core.exceptions import DomainError
from app.core.permissions import Permission, can
from app.models.delivery import DeliveryStatus
from app.models.user import User
from app.services.briefing_service import BriefingService
from app.services.delivery_service import DeliveryService
from app.services.forecast_service import ForecastService
from app.services.inventory_service import InventoryService
from app.services.product_service import ProductService
from app.services.report_service import ReportService
from app.services.sale_service import SaleService

# Enough to answer, small enough to keep each request cheap and fast.
MAX_ROWS = 15


def _object(properties: dict[str, Any]) -> dict[str, Any]:
    # strict tool use: every property required, nothing extra, so the input always fits.
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


PERIOD = {
    "date_from": {"type": "string", "description": "First day, YYYY-MM-DD."},
    "date_to": {"type": "string", "description": "Last day, YYYY-MM-DD, included."},
}
HORIZON = {
    "days": {"type": "integer", "enum": [7, 14], "description": "How many days ahead: 7 or 14."}
}


@dataclass(frozen=True)
class Tool:
    name: str
    description: str
    input_schema: dict[str, Any]
    # None: everyone in the store may use it, as everyone may look things up in the app.
    permission: Permission | None
    # The page of the app where a person sees the same thing, linked under the answer.
    page: str

    def definition(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "description": self.description,
            "input_schema": self.input_schema,
            "strict": True,
        }


TOOLS = [
    Tool(
        "find_products",
        "Finds products of the store by name, brand or barcode, with stock on the shelf, "
        "purchase and sale price, markup and margin. Use it to learn a product's id or details.",
        _object({"search": {"type": "string", "description": "Part of the name or a barcode."}}),
        None,
        "products",
    ),
    Tool(
        "stock_batches",
        "Lists the batches on the shelf with their expiry dates and remaining quantity, the "
        "earliest expiry first. status: in_stock, expiring (today and the next 7 days) or expired.",
        _object(
            {
                "product_search": {
                    "type": "string",
                    "description": "Part of a product name, or an empty string for all products.",
                },
                "status": {"type": "string", "enum": ["in_stock", "expiring", "expired"]},
            }
        ),
        None,
        "inventory",
    ),
    Tool(
        "deliveries",
        "Lists deliveries ordered from suppliers: on the way, received or cancelled, newest first.",
        _object({"status": {"type": "string", "enum": ["ordered", "received", "cancelled"]}}),
        None,
        "deliveries",
    ),
    Tool(
        "sales_summary",
        "Number of sales, revenue, cost of the goods and profit for a period.",
        _object(PERIOD),
        Permission.SEE_FINANCES,
        "sales",
    ),
    Tool(
        "daily_sales",
        "Sales, revenue and profit for every day of a period (at most 62 days).",
        _object(PERIOD),
        Permission.SEE_FINANCES,
        "sales",
    ),
    Tool(
        "top_products",
        "The products that earned the most profit in a period, with quantity and revenue.",
        _object(PERIOD),
        Permission.SEE_FINANCES,
        "dashboard",
    ),
    Tool(
        "waste_report",
        "What was written off in a period, valued at purchase prices, by reason.",
        _object(PERIOD),
        Permission.SEE_FINANCES,
        "dashboard",
    ),
    Tool(
        "todays_briefing",
        "Today's notes for the owner: expired goods, goods that will expire unsold, products "
        "that run out before a delivery, late deliveries, products selling above the forecast.",
        _object({}),
        Permission.SEE_FINANCES,
        "dashboard",
    ),
    Tool(
        "forecast",
        "Expected sales per product for the next days, the stock that can still be sold and the "
        "shortage, with the forecasting model chosen for this store.",
        _object(HORIZON),
        Permission.PLAN,
        "forecast",
    ),
    Tool(
        "order_suggestions",
        "What to order and how much to cover the next days, with the reasoning: expected sales, "
        "safety buffer, usable stock, goods on the way, the supplier and the cost.",
        _object(HORIZON),
        Permission.PLAN,
        "orders",
    ),
]
BY_NAME = {tool.name: tool for tool in TOOLS}


def tools_for(user: User) -> list[Tool]:
    return [tool for tool in TOOLS if tool.permission is None or can(user.role, tool.permission)]


class ToolInputError(Exception):
    """Input the model got wrong: told back to it, so it can try again."""


def _day(value: Any) -> date:
    try:
        return date.fromisoformat(str(value))
    except ValueError as error:
        raise ToolInputError(f"'{value}' is not a date. Use YYYY-MM-DD") from error


def _number(value: Decimal | float | None) -> float | None:
    return None if value is None else round(float(value), 3)


def _percent(part: Decimal, whole: Decimal) -> float | None:
    return None if whole == 0 else round(float(part / whole * 100), 1)


class AssistantTools:
    def __init__(self, session: Session, user: User) -> None:
        self.user = user
        self.store_id = user.store_id
        self.currency = user.store.currency
        self.session = session

    def run(self, name: str, tool_input: dict[str, Any]) -> tuple[str, bool]:
        """The result as JSON text, and whether it is an error to show the model."""
        tool = BY_NAME.get(name)
        if tool is None or tool not in tools_for(self.user):
            return f"Unknown tool '{name}'", True
        handlers: dict[str, Callable[[dict[str, Any]], Any]] = {
            "find_products": self._find_products,
            "stock_batches": self._stock_batches,
            "deliveries": self._deliveries,
            "sales_summary": self._sales_summary,
            "daily_sales": self._daily_sales,
            "top_products": self._top_products,
            "waste_report": self._waste_report,
            "todays_briefing": self._briefing,
            "forecast": self._forecast,
            "order_suggestions": self._orders,
        }
        try:
            result = handlers[name](tool_input)
        except ToolInputError as error:
            return str(error), True
        except DomainError as error:
            # Our own refusals (a period too long, ...) are worded for people: pass them on.
            return error.message, True
        return json.dumps(result, ensure_ascii=False, default=str), False

    # Everyone

    def _find_products(self, tool_input: dict[str, Any]) -> Any:
        products, total = ProductService(self.session).list_products(
            self.store_id,
            search=str(tool_input.get("search", "")).strip() or None,
            active=True,
            sort="name",
            order="asc",
            limit=MAX_ROWS,
            offset=0,
        )
        return {
            "currency": self.currency,
            "found": total,
            "products": [
                {
                    "id": product.id,
                    "name": product.name,
                    "category": product.category,
                    "barcode": product.barcode,
                    "unit": product.unit,
                    "stock": _number(product.stock),
                    "purchase_price": _number(product.purchase_price),
                    "sale_price": _number(product.sale_price),
                    "markup_percent": _percent(
                        product.sale_price - product.purchase_price, product.purchase_price
                    ),
                    "margin_percent": _percent(
                        product.sale_price - product.purchase_price, product.sale_price
                    ),
                    "supplier": product.supplier.name if product.supplier else None,
                }
                for product in products
            ],
        }

    def _stock_batches(self, tool_input: dict[str, Any]) -> Any:
        status = tool_input.get("status")
        if status not in ("in_stock", "expiring", "expired"):
            raise ToolInputError("status must be in_stock, expiring or expired")
        batches, total = InventoryService(self.session).list_batches(
            self.store_id,
            product_id=None,
            status=status,
            search=str(tool_input.get("product_search", "")).strip() or None,
            limit=MAX_ROWS,
            offset=0,
        )
        return {
            "currency": self.currency,
            "found": total,
            "batches": [
                {
                    "product": batch.product.name,
                    "unit": batch.product.unit,
                    "lot": batch.lot_code,
                    "expiry_date": batch.expiry_date,
                    "remaining": _number(batch.remaining_quantity),
                    "purchase_price": _number(batch.purchase_price),
                }
                for batch in batches
            ],
        }

    def _deliveries(self, tool_input: dict[str, Any]) -> Any:
        try:
            status = DeliveryStatus(tool_input.get("status"))
        except ValueError as error:
            raise ToolInputError("status must be ordered, received or cancelled") from error
        deliveries, total = DeliveryService(self.session).list_deliveries(
            self.store_id, status=status, limit=MAX_ROWS, offset=0
        )
        return {
            "currency": self.currency,
            "found": total,
            "deliveries": [
                {
                    "number": delivery.id,
                    "supplier": delivery.supplier.name,
                    "expected_on": delivery.expected_on,
                    "received_at": delivery.received_at,
                    "ordered_total": _number(delivery.ordered_total),
                    "products": [
                        {
                            "name": item.product.name,
                            "ordered": _number(item.ordered_quantity),
                            "unit": item.product.unit,
                        }
                        for item in delivery.items
                    ],
                }
                for delivery in deliveries
            ],
        }

    # Money: owners and managers

    def _period(self, tool_input: dict[str, Any]) -> tuple[date, date]:
        return _day(tool_input.get("date_from")), _day(tool_input.get("date_to"))

    def _sales_summary(self, tool_input: dict[str, Any]) -> Any:
        date_from, date_to = self._period(tool_input)
        summary = SaleService(self.session).summarize(
            self.store_id, date_from=date_from, date_to=date_to
        )
        return {
            "currency": self.currency,
            "sales": summary.sales,
            "revenue": _number(summary.revenue),
            "cost_of_goods": _number(summary.cost),
            "profit": _number(summary.profit),
            "markup_percent": _percent(summary.profit, summary.cost),
            "margin_percent": _percent(summary.profit, summary.revenue),
        }

    def _daily_sales(self, tool_input: dict[str, Any]) -> Any:
        date_from, date_to = self._period(tool_input)
        if (date_to - date_from).days > 61:
            raise ToolInputError("At most 62 days at a time. Use sales_summary for longer periods")
        days = SaleService(self.session).daily(self.store_id, date_from=date_from, date_to=date_to)
        return {
            "currency": self.currency,
            "days": [
                {
                    "day": day.day,
                    "sales": day.sales,
                    "revenue": _number(day.revenue),
                    "profit": _number(day.profit),
                }
                for day in days
            ],
        }

    def _top_products(self, tool_input: dict[str, Any]) -> Any:
        date_from, date_to = self._period(tool_input)
        rows = ReportService(self.session).top_products(
            self.store_id, date_from=date_from, date_to=date_to, limit=10
        )
        return {
            "currency": self.currency,
            "products": [
                {
                    "name": row.product.name,
                    "unit": row.product.unit,
                    "quantity_sold": _number(row.quantity),
                    "revenue": _number(row.revenue),
                    "profit": _number(row.profit),
                }
                for row in rows
            ],
        }

    def _waste_report(self, tool_input: dict[str, Any]) -> Any:
        date_from, date_to = self._period(tool_input)
        report = ReportService(self.session).waste(
            self.store_id, date_from=date_from, date_to=date_to
        )
        return {
            "currency": self.currency,
            "total_at_purchase_prices": _number(report.total),
            "by_reason": [
                {"reason": row.reason, "value": _number(row.value), "write_offs": row.write_offs}
                for row in report.reasons
            ],
        }

    def _briefing(self, tool_input: dict[str, Any]) -> Any:
        briefing = BriefingService(self.session).briefing(self.store_id)
        return {
            "currency": self.currency,
            "notes": [
                note.model_dump(mode="json", exclude_none=True)
                for note in briefing.notes[:MAX_ROWS]
            ],
        }

    # Planning: owners and managers

    def _horizon(self, tool_input: dict[str, Any]) -> int:
        days = tool_input.get("days")
        if days not in (7, 14):
            raise ToolInputError("days must be 7 or 14")
        return days

    def _forecast(self, tool_input: dict[str, Any]) -> Any:
        report = ForecastService(self.session).forecast(self.store_id, self._horizon(tool_input))
        return {
            "days": report.horizon,
            "model": report.method,
            "products_with_too_little_history": report.not_enough_history,
            "products": [
                {
                    "name": item.product.name,
                    "unit": item.product.unit,
                    "expected_sales": _number(item.total),
                    "sellable_stock": _number(item.stock),
                    "shortage": _number(item.shortage),
                }
                for item in report.items[:MAX_ROWS]
            ],
        }

    def _orders(self, tool_input: dict[str, Any]) -> Any:
        report = ForecastService(self.session).orders(self.store_id, self._horizon(tool_input))
        return {
            "currency": self.currency,
            "days": report.days,
            "model": report.method,
            "lines": [
                {
                    "product": line.product.name,
                    "unit": line.product.unit,
                    "supplier": line.supplier.name if line.supplier else None,
                    "order": _number(line.order),
                    "cost": _number(line.cost),
                    "expected_sales": _number(line.expected),
                    "safety_buffer": _number(line.buffer),
                    "sold_from_stock": _number(line.from_stock),
                    "expiring_unsold": _number(line.expiring_unsold),
                    "on_the_way": _number(line.on_the_way),
                }
                for line in report.items[:MAX_ROWS]
            ],
        }
