package com.routemate.dto;

import com.routemate.domain.BookingType;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record BookingRequest(
        @NotNull(message = "Trip ID is required")
        UUID tripId,

        Integer seats,
        Integer bookedSeats,
        Double parcelWeightKg,
        BookingType bookingType
) {
    public int resolvedSeats() {
        if (bookedSeats != null) return bookedSeats;
        if (seats != null) return seats;
        return 0;
    }

    public double resolvedParcelWeight() {
        return parcelWeightKg != null ? parcelWeightKg : 0.0;
    }

    public BookingType resolvedType() {
        return bookingType != null ? bookingType : BookingType.SEAT;
    }
}
