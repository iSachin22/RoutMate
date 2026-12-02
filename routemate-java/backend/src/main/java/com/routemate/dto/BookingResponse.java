package com.routemate.dto;

import com.routemate.domain.Booking;
import com.routemate.domain.BookingStatus;
import com.routemate.domain.BookingType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record BookingResponse(
        UUID id,
        UUID bookingId,
        UUID tripId,
        String originName,
        String destinationName,
        Instant departureTime,
        UUID passengerId,
        String passengerName,
        String driverName,
        BookingType bookingType,
        int seatsBooked,
        int bookedSeats,
        double parcelWeightKg,
        BigDecimal totalFare,
        BigDecimal calculatedFare,
        String otpCode,
        BookingStatus status,
        Instant bookedAt
) {
    public static BookingResponse from(Booking booking) {
        return new BookingResponse(
                booking.getId(),
                booking.getId(),
                booking.getTrip().getId(),
                booking.getTrip().getOriginName(),
                booking.getTrip().getDestinationName(),
                booking.getTrip().getDepartureTime(),
                booking.getPassenger().getId(),
                booking.getPassenger().getName(),
                booking.getTrip().getDriver().getName(),
                booking.getBookingType(),
                booking.getSeatsBooked(),
                booking.getSeatsBooked(),
                booking.getParcelWeightKg(),
                booking.getTotalFare(),
                booking.getTotalFare(),
                booking.getOtpCode(),
                booking.getStatus(),
                booking.getBookedAt()
        );
    }
}
