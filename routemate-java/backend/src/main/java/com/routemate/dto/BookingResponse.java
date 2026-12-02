package com.routemate.dto;

import com.routemate.domain.Booking;
import com.routemate.domain.BookingStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record BookingResponse(
        UUID id,
        UUID tripId,
        String originName,
        String destinationName,
        Instant departureTime,
        UUID passengerId,
        String passengerName,
        String driverName,
        int seatsBooked,
        BigDecimal totalFare,
        BookingStatus status,
        Instant bookedAt
) {
    public static BookingResponse from(Booking booking) {
        return new BookingResponse(
                booking.getId(),
                booking.getTrip().getId(),
                booking.getTrip().getOriginName(),
                booking.getTrip().getDestinationName(),
                booking.getTrip().getDepartureTime(),
                booking.getPassenger().getId(),
                booking.getPassenger().getName(),
                booking.getTrip().getDriver().getName(),
                booking.getSeatsBooked(),
                booking.getTotalFare(),
                booking.getStatus(),
                booking.getBookedAt()
        );
    }
}
