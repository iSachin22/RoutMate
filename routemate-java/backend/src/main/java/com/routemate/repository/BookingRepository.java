package com.routemate.repository;

import com.routemate.domain.Booking;
import com.routemate.domain.BookingStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface BookingRepository extends JpaRepository<Booking, UUID> {
    List<Booking> findByPassengerIdOrderByBookedAtDesc(UUID passengerId);
    List<Booking> findByTripIdOrderByBookedAtDesc(UUID tripId);
    boolean existsByTripIdAndPassengerIdAndStatus(UUID tripId, UUID passengerId, BookingStatus status);
}
