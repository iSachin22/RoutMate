package com.routemate.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record BookingRequest(
        @NotNull(message = "Trip ID is required")
        UUID tripId,

        @Min(value = 1, message = "At least 1 seat must be booked")
        int seats
) {
}
