"""
GroupSync — TBO Hotel API Service Layer
Wraps all TBO Holidays Hotel API V2.1 calls with proper auth, timeouts,
error handling, and structured logging.
"""
import logging
from typing import Any

import requests
from django.conf import settings

logger = logging.getLogger(__name__)

# TBO response status codes
TBO_STATUS = {
    200: "SUCCESS",
    201: "NO_AVAILABILITY",
    207: "RATE_UNAVAILABLE",
    300: "INSUFFICIENT_BALANCE",
    315: "BOOKINGCODE_EXPIRED",
    400: "INVALID_REQUEST",
    401: "UNAUTHORIZED",
    405: "BOOKING_FAIL",
    429: "LIMIT_EXCEEDED",
    479: "CANCEL_FAIL",
    500: "UNEXPECTED_ERROR",
}


class TBOError(Exception):
    def __init__(self, status_code: int, message: str, raw: dict | None = None):
        self.status_code = status_code
        self.message = message
        self.raw = raw or {}
        super().__init__(f"TBO Error {status_code}: {message}")


class TBOHotelService:
    """Proxy service wrapping all TBO Hotel API endpoints."""

    def __init__(self):
        self.base_url = settings.TBO_API_BASE_URL.rstrip("/")
        self.auth = (settings.TBO_USERNAME, settings.TBO_PASSWORD)
        self.session = requests.Session()
        self.session.auth = self.auth
        self.session.headers.update({"Content-Type": "application/json"})

    # ── Internal helpers ────────────────────────────────────────────────────

    def _post(self, endpoint: str, payload: dict, timeout: float = 30) -> dict:
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        logger.debug("TBO POST %s payload=%s", url, payload)
        try:
            resp = self.session.post(url, json=payload, timeout=timeout)
            return self._handle_response(resp, url)
        except requests.Timeout:
            logger.error("TBO timeout on %s after %ss", url, timeout)
            raise TBOError(408, f"TBO API timed out after {timeout}s on {endpoint}")
        except requests.ConnectionError as exc:
            logger.error("TBO connection error on %s: %s", url, exc)
            raise TBOError(503, "Cannot reach TBO API")

    def _get(self, endpoint: str, params: dict | None = None, timeout: float = 15) -> dict:
        url = f"{self.base_url}/{endpoint.lstrip('/')}"
        logger.debug("TBO GET %s params=%s", url, params)
        try:
            resp = self.session.get(url, params=params, timeout=timeout)
            return self._handle_response(resp, url)
        except requests.Timeout:
            raise TBOError(408, f"TBO API timed out on {endpoint}")
        except requests.ConnectionError as exc:
            raise TBOError(503, f"Cannot reach TBO API: {exc}")

    def _handle_response(self, resp: requests.Response, url: str) -> dict:
        try:
            data = resp.json()
        except ValueError:
            logger.error("TBO non-JSON response from %s: %s", url, resp.text[:500])
            raise TBOError(500, "TBO returned non-JSON response")

        status_code = data.get("Status", {}).get("Code") if isinstance(data.get("Status"), dict) else data.get("Status")

        if status_code is None:
            # Some endpoints wrap differently; treat HTTP errors
            if not resp.ok:
                raise TBOError(resp.status_code, resp.text[:200], data)
            return data

        if status_code == 200:
            return data

        status_desc = TBO_STATUS.get(status_code, "UNKNOWN")
        logger.warning("TBO %s from %s: code=%s", status_desc, url, status_code)
        raise TBOError(status_code, status_desc, data)

    # ── Public API methods ──────────────────────────────────────────────────

    def country_list(self) -> list[dict]:
        """GET CountryList — all available countries."""
        data = self._get("CountryList")
        return data.get("CountryList", [])

    def city_list(self, country_code: str) -> list[dict]:
        """POST CityList — cities for a given country code."""
        data = self._post("CityList", {"CountryCode": country_code})
        return data.get("CityList", [])

    def hotel_code_list(self) -> list[dict]:
        """GET hotelcodelist — full hotel code list (large, cache this)."""
        data = self._get("hotelcodelist")
        return data.get("Hotels", [])

    def tbo_hotel_code_list(self, city_code: str, is_detailed: bool = True) -> list[dict]:
        """POST TBOHotelCodeList — hotels for a city."""
        data = self._post(
            "TBOHotelCodeList",
            {"CityCode": city_code, "IsDetailedResponse": is_detailed},
        )
        return data.get("Hotels", [])

    def hotel_details(
        self,
        hotel_code: str,
        language: str = "EN",
        is_room_detail_required: bool = True,
    ) -> dict:
        """POST HotelDetails — full hotel info including images, facilities, room details."""
        data = self._post(
            "HotelDetails",
            {
                "Hotelcodes": hotel_code,
                "language": language,
                "IsRoomDetailRequired": is_room_detail_required,
            },
        )
        hotels = data.get("HotelDetails", [])
        return hotels[0] if hotels else {}

    def search(
        self,
        check_in: str,
        check_out: str,
        hotel_codes: str,
        guest_nationality: str,
        pax_rooms: list[dict],
        filters: dict | None = None,
        is_detailed: bool = False,
        response_time: float = 23.0,
    ) -> list[dict]:
        """POST Search — find available rooms. Returns HotelResult list."""
        payload: dict[str, Any] = {
            "CheckIn": check_in,
            "CheckOut": check_out,
            "HotelCodes": hotel_codes,
            "GuestNationality": guest_nationality,
            "PaxRooms": pax_rooms,
            "ResponseTime": response_time,
            "IsDetailedResponse": is_detailed,
            "Filters": filters or {"Refundable": False, "NoOfRooms": 0, "MealType": "All"},
        }
        data = self._post("Search", payload, timeout=25)
        return data.get("HotelResult", [])

    def prebook(self, booking_code: str, payment_mode: str = "Limit") -> dict:
        """POST PreBook — validate availability + get final price & cancel policies."""
        data = self._post(
            "PreBook",
            {"BookingCode": booking_code, "PaymentMode": payment_mode},
            timeout=25,
        )
        return data.get("HotelResult", data)

    def book(
        self,
        booking_code: str,
        customer_details: list[dict],
        total_fare: float,
        email: str,
        phone: str,
        client_reference_id: str,
        booking_reference_id: str,
        booking_type: str = "Voucher",
        payment_mode: str = "Limit",
    ) -> dict:
        """POST Book — confirm booking. Returns ConfirmationNumber."""
        payload = {
            "BookingCode": booking_code,
            "CustomerDetails": customer_details,
            "ClientReferenceId": client_reference_id,
            "BookingReferenceId": booking_reference_id,
            "TotalFare": total_fare,
            "EmailId": email,
            "PhoneNumber": phone,
            "BookingType": booking_type,
            "PaymentMode": payment_mode,
        }
        data = self._post("Book", payload, timeout=125)
        return data.get("HotelResult", data)

    def cancel(self, confirmation_number: str) -> dict:
        """POST Cancel — cancel a booking by TBO ConfirmationNumber."""
        data = self._post("Cancel", {"ConfirmationNumber": confirmation_number})
        return data

    def booking_detail(
        self,
        confirmation_number: str | None = None,
        booking_reference_id: str | None = None,
    ) -> dict:
        """POST BookingDetail — fetch full booking details."""
        if not confirmation_number and not booking_reference_id:
            raise ValueError("Provide confirmation_number or booking_reference_id")
        payload: dict = {}
        if confirmation_number:
            payload["ConfirmationNumber"] = confirmation_number
        if booking_reference_id:
            payload["BookingReferenceId"] = booking_reference_id
        data = self._post("BookingDetail", payload)
        return data.get("HotelResult", data)


# ── Module-level singleton ───────────────────────────────────────────────────
import os as _os

if _os.environ.get("TBO_MOCK_MODE", "false").lower() in ("true", "1", "yes"):
    from .mock_tbo import MockTBOHotelService as _ServiceClass
else:
    _ServiceClass = TBOHotelService  # type: ignore[assignment]

tbo_service: TBOHotelService = _ServiceClass()  # type: ignore[assignment]
