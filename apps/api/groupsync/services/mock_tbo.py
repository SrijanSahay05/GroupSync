"""
Mock TBO Service — returns realistic dummy data for local development.
Zero real HTTP calls. Toggle via TBO_MOCK_MODE=true in env.
"""
import uuid
from datetime import datetime, timedelta


def _booking_code(hotel_code: str) -> str:
    return f"{hotel_code}!TB!1!TB!{uuid.uuid4()}"


# ── Static mock data ─────────────────────────────────────────────────────────

COUNTRIES = [
    {"CountryCode": "IN", "CountryName": "India"},
    {"CountryCode": "AE", "CountryName": "United Arab Emirates"},
    {"CountryCode": "TH", "CountryName": "Thailand"},
    {"CountryCode": "SG", "CountryName": "Singapore"},
    {"CountryCode": "MY", "CountryName": "Malaysia"},
    {"CountryCode": "US", "CountryName": "United States"},
    {"CountryCode": "GB", "CountryName": "United Kingdom"},
    {"CountryCode": "FR", "CountryName": "France"},
    {"CountryCode": "JP", "CountryName": "Japan"},
    {"CountryCode": "AU", "CountryName": "Australia"},
]

CITIES = {
    "IN": [
        {"CityCode": "GOA", "CityName": "Goa"},
        {"CityCode": "BOM", "CityName": "Mumbai"},
        {"CityCode": "DEL", "CityName": "Delhi"},
        {"CityCode": "BLR", "CityName": "Bangalore"},
        {"CityCode": "MAA", "CityName": "Chennai"},
        {"CityCode": "HYD", "CityName": "Hyderabad"},
        {"CityCode": "UDZ", "CityName": "Udaipur"},
        {"CityCode": "JAI", "CityName": "Jaipur"},
        {"CityCode": "AGR", "CityName": "Agra"},
        {"CityCode": "CCU", "CityName": "Kolkata"},
    ],
    "AE": [
        {"CityCode": "DXB", "CityName": "Dubai"},
        {"CityCode": "AUH", "CityName": "Abu Dhabi"},
        {"CityCode": "SHJ", "CityName": "Sharjah"},
    ],
    "TH": [
        {"CityCode": "BKK", "CityName": "Bangkok"},
        {"CityCode": "HKT", "CityName": "Phuket"},
        {"CityCode": "CNX", "CityName": "Chiang Mai"},
    ],
}

HOTELS = {
    "GOA": [
        {"HotelCode": "1247101", "HotelName": "Grand Hyatt Goa", "StarRating": "FiveStar"},
        {"HotelCode": "1120548", "HotelName": "Taj Exotica Resort & Spa Goa", "StarRating": "FiveStar"},
        {"HotelCode": "1034201", "HotelName": "Leela Goa", "StarRating": "FiveStar"},
        {"HotelCode": "2045100", "HotelName": "Novotel Goa Resort & Spa", "StarRating": "FourStar"},
        {"HotelCode": "3012890", "HotelName": "Radisson Blu Resort Goa", "StarRating": "FiveStar"},
    ],
    "DXB": [
        {"HotelCode": "4001101", "HotelName": "Burj Al Arab", "StarRating": "FiveStar"},
        {"HotelCode": "4001202", "HotelName": "Atlantis The Palm", "StarRating": "FiveStar"},
        {"HotelCode": "4001303", "HotelName": "JW Marriott Dubai", "StarRating": "FiveStar"},
    ],
    "BKK": [
        {"HotelCode": "5001101", "HotelName": "Mandarin Oriental Bangkok", "StarRating": "FiveStar"},
        {"HotelCode": "5001202", "HotelName": "The Peninsula Bangkok", "StarRating": "FiveStar"},
    ],
}

HOTEL_DETAILS = {
    "1247101": {
        "HotelCode": "1247101",
        "HotelName": "Grand Hyatt Goa",
        "HotelCategory": "Resort",
        "HotelRating": 5,
        "Address": "Bambolim Beach Resort, Bambolim Bay, North Goa - 403206",
        "CityName": "Goa",
        "CountryName": "India",
        "PhoneNumber": "+91 832 2301234",
        "FaxNumber": "+91 832 2301235",
        "Description": "Nestled along 30 acres of lush tropical gardens with a pristine beach, Grand Hyatt Goa is a luxurious 5-star resort offering world-class amenities and exceptional service. Features multiple dining outlets, a spa, pools, and event spaces.",
        "Images": [
            "https://images.trvl-media.com/lodging/2000000/1880000/1878600/1878537/8e7ac4be.jpg",
            "https://images.trvl-media.com/lodging/2000000/1880000/1878600/1878537/3b8e9c4a.jpg",
            "https://images.trvl-media.com/lodging/2000000/1880000/1878600/1878537/5f0f2e1d.jpg",
        ],
        "Facilities": [
            {"FacilityName": "Swimming Pool"},
            {"FacilityName": "Spa"},
            {"FacilityName": "Fitness Center"},
            {"FacilityName": "Beach Access"},
            {"FacilityName": "Restaurant"},
            {"FacilityName": "Bar"},
            {"FacilityName": "Conference Rooms"},
            {"FacilityName": "WiFi"},
            {"FacilityName": "Parking"},
            {"FacilityName": "Room Service"},
        ],
        "Rooms": [
            {
                "RoomId": "R001",
                "RoomName": "Grand Room, 1 King Bed",
                "RoomDescription": "Spacious 48 sqm room with garden view",
                "RoomImages": [],
            },
            {
                "RoomId": "R002",
                "RoomName": "Grand Room, Sea View",
                "RoomDescription": "48 sqm room with stunning sea views",
                "RoomImages": [],
            },
            {
                "RoomId": "R003",
                "RoomName": "Grand Suite",
                "RoomDescription": "Luxurious 96 sqm suite with private terrace",
                "RoomImages": [],
            },
        ],
    },
}


def _make_search_results(hotel_codes: str, check_in: str, check_out: str, pax_rooms: list) -> list:
    """Generate realistic search results for the given hotel codes."""
    results = []
    codes = [c.strip() for c in hotel_codes.split(",")]
    hotel_names = {
        "1247101": "Grand Hyatt Goa",
        "1120548": "Taj Exotica Resort & Spa Goa",
        "1034201": "Leela Goa",
        "2045100": "Novotel Goa Resort & Spa",
        "3012890": "Radisson Blu Resort Goa",
        "4001101": "Burj Al Arab",
        "4001202": "Atlantis The Palm",
        "4001303": "JW Marriott Dubai",
        "5001101": "Mandarin Oriental Bangkok",
        "5001202": "The Peninsula Bangkok",
    }

    try:
        ci = datetime.strptime(check_in, "%Y-%m-%d")
        co = datetime.strptime(check_out, "%Y-%m-%d")
        nights = max(1, (co - ci).days)
    except Exception:
        nights = 1

    for code in codes[:5]:  # max 5 hotels in mock
        name = hotel_names.get(code, f"Hotel {code}")
        base_rate = {"1247101": 8500, "1120548": 12000, "4001101": 45000}.get(code, 6500)

        rooms = [
            {
                "Name": "Deluxe Room, 1 King Bed",
                "RoomID": "R001",
                "BookingCode": _booking_code(code),
                "TotalFare": round(base_rate * nights, 2),
                "TotalTax": round(base_rate * nights * 0.18, 2),
                "MealType": "BreakFast",
                "IsRefundable": True,
                "Inclusion": "Complimentary breakfast for 2. High-speed WiFi included.",
                "MaxAdults": 2,
                "MaxChildren": 2,
                "MaxChildAge": 12,
                "Supplements": [
                    {
                        "Type": "AtProperty",
                        "Description": "Resort fee: ₹1,500 per night per room",
                        "Price": 1500 * nights,
                        "Currency": "INR",
                    }
                ],
                "CancelPolicies": [
                    {
                        "FromDate": (ci - timedelta(days=7)).strftime("%Y-%m-%dT00:00:00"),
                        "ChargeType": "Fixed",
                        "CancellationCharge": round(base_rate * nights * 0.50, 2),
                    },
                    {
                        "FromDate": (ci - timedelta(days=2)).strftime("%Y-%m-%dT00:00:00"),
                        "ChargeType": "Fixed",
                        "CancellationCharge": round(base_rate * nights, 2),
                    },
                ],
                "RecommendedSellingRate": round(base_rate * nights * 1.05, 2),
            },
            {
                "Name": "Premium Room, Sea View",
                "RoomID": "R002",
                "BookingCode": _booking_code(code),
                "TotalFare": round(base_rate * nights * 1.3, 2),
                "TotalTax": round(base_rate * nights * 1.3 * 0.18, 2),
                "MealType": "Half_Board",
                "IsRefundable": True,
                "Inclusion": "Breakfast & dinner included. Sea-facing balcony. WiFi included.",
                "MaxAdults": 3,
                "MaxChildren": 2,
                "MaxChildAge": 12,
                "Supplements": [],
                "CancelPolicies": [
                    {
                        "FromDate": (ci - timedelta(days=14)).strftime("%Y-%m-%dT00:00:00"),
                        "ChargeType": "Fixed",
                        "CancellationCharge": round(base_rate * nights * 1.3 * 0.30, 2),
                    }
                ],
                "RecommendedSellingRate": round(base_rate * nights * 1.3 * 1.05, 2),
            },
            {
                "Name": "Suite with Private Pool",
                "RoomID": "R003",
                "BookingCode": _booking_code(code),
                "TotalFare": round(base_rate * nights * 2.5, 2),
                "TotalTax": round(base_rate * nights * 2.5 * 0.18, 2),
                "MealType": "All_Inclusive_All_Meal",
                "IsRefundable": False,
                "Inclusion": "All meals + beverages. Private pool. Butler service. Airport transfers.",
                "MaxAdults": 4,
                "MaxChildren": 3,
                "MaxChildAge": 14,
                "Supplements": [],
                "CancelPolicies": [
                    {
                        "FromDate": (ci - timedelta(days=30)).strftime("%Y-%m-%dT00:00:00"),
                        "ChargeType": "Fixed",
                        "CancellationCharge": round(base_rate * nights * 2.5, 2),
                    }
                ],
                "RecommendedSellingRate": round(base_rate * nights * 2.5 * 1.05, 2),
            },
        ]

        results.append(
            {
                "HotelCode": code,
                "HotelName": name,
                "HotelCategory": "Resort",
                "StarRating": "FiveStar",
                "Rooms": rooms,
            }
        )

    return results


# ── Mock service class ────────────────────────────────────────────────────────

class MockTBOHotelService:
    """Drop-in replacement for TBOHotelService using canned data."""

    def country_list(self) -> list:
        return COUNTRIES

    def city_list(self, country_code: str) -> list:
        return CITIES.get(country_code, [
            {"CityCode": f"{country_code}01", "CityName": f"City 1 ({country_code})"},
            {"CityCode": f"{country_code}02", "CityName": f"City 2 ({country_code})"},
        ])

    def hotel_code_list(self) -> list:
        return []

    def tbo_hotel_code_list(self, city_code: str, is_detailed: bool = True) -> list:
        return HOTELS.get(city_code, [
            {"HotelCode": "9999001", "HotelName": f"Sample Hotel {city_code} A", "StarRating": "FourStar"},
            {"HotelCode": "9999002", "HotelName": f"Sample Hotel {city_code} B", "StarRating": "FiveStar"},
        ])

    def hotel_details(self, hotel_code: str, language: str = "EN", is_room_detail_required: bool = True) -> dict:
        return HOTEL_DETAILS.get(hotel_code, {
            "HotelCode": hotel_code,
            "HotelName": f"Hotel {hotel_code}",
            "HotelCategory": "Hotel",
            "HotelRating": 4,
            "Address": "123 Sample Street",
            "CityName": "Sample City",
            "Description": "A comfortable hotel with modern amenities and excellent service.",
            "Images": [
                "https://images.trvl-media.com/lodging/1000000/620000/610100/610090/85b3f17e.jpg",
            ],
            "Facilities": [
                {"FacilityName": "Swimming Pool"},
                {"FacilityName": "WiFi"},
                {"FacilityName": "Restaurant"},
                {"FacilityName": "Fitness Center"},
            ],
            "Rooms": [],
        })

    def search(
        self,
        check_in: str,
        check_out: str,
        hotel_codes: str,
        guest_nationality: str,
        pax_rooms: list,
        filters: dict | None = None,
        is_detailed: bool = False,
        response_time: float = 23.0,
    ) -> list:
        return _make_search_results(hotel_codes, check_in, check_out, pax_rooms)

    def prebook(self, booking_code: str, payment_mode: str = "Limit") -> dict:
        # Extract hotel code from booking code (format: HOTELCODE!TB!...)
        hotel_code = booking_code.split("!")[0] if "!" in booking_code else "1247101"
        base_fare = 8500.0

        return {
            "BookingCode": booking_code,
            "Status": 200,
            "TotalFare": base_fare,
            "TotalTax": round(base_fare * 0.18, 2),
            "ExtraGuestCharges": 0,
            "CancelPolicies": [
                {
                    "FromDate": (datetime.now() + timedelta(days=3)).strftime("%Y-%m-%dT00:00:00"),
                    "ChargeType": "Fixed",
                    "CancellationCharge": round(base_fare * 0.50, 2),
                }
            ],
            "RateConditions": [
                "Rate is valid for Indian nationals only.",
                "Check-in time: 14:00. Check-out time: 12:00.",
                "Government-issued photo ID required at check-in.",
            ],
            "Amenities": ["Free WiFi", "Swimming Pool", "Complimentary Breakfast"],
            "Supplements": [
                {
                    "Type": "AtProperty",
                    "Description": "Resort fee: ₹1,500 per night per room",
                }
            ],
            "RecommendedSellingRate": round(base_fare * 1.05, 2),
        }

    def book(
        self,
        booking_code: str,
        customer_details: list,
        total_fare: float,
        email: str,
        phone: str,
        client_reference_id: str,
        booking_reference_id: str,
        booking_type: str = "Voucher",
        payment_mode: str = "Limit",
    ) -> dict:
        confirmation = f"MOCK{uuid.uuid4().hex[:6].upper()}"
        return {
            "ConfirmationNumber": confirmation,
            "BookingReferenceId": booking_reference_id,
            "ClientReferenceId": client_reference_id,
            "Status": 200,
            "TotalFare": total_fare,
            "VoucherStatus": True,
            "BookingStatus": "Confirmed",
        }

    def cancel(self, confirmation_number: str) -> dict:
        return {
            "ConfirmationNumber": confirmation_number,
            "Status": 200,
            "Message": "Booking cancelled successfully.",
        }

    def booking_detail(
        self,
        confirmation_number: str | None = None,
        booking_reference_id: str | None = None,
    ) -> dict:
        return {
            "ConfirmationNumber": confirmation_number or "MOCKABC123",
            "BookingReferenceId": booking_reference_id or "GS-MOCK-001",
            "Status": "Confirmed",
            "HotelName": "Grand Hyatt Goa",
            "CheckIn": "2026-12-10",
            "CheckOut": "2026-12-13",
            "TotalFare": 8500.0,
            "BookingStatus": "Confirmed",
        }
