package com.routemate.service;

import com.routemate.domain.Booking;
import com.routemate.domain.BookingStatus;
import com.routemate.domain.Trip;
import com.routemate.domain.TripStatus;
import com.routemate.domain.User;
import com.routemate.dto.BookingRequest;
import com.routemate.dto.BookingResponse;
import com.routemate.exception.ApiException;
import com.routemate.repository.BookingRepository;
import com.routemate.repository.TripRepository;
import com.routemate.repository.UserRepository;
import jakarta.persistence.OptimisticLockException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Service
public class BookingService {

    private final BookingRepository bookingRepository;
    private final TripRepository tripRepository;
    private final UserRepository userRepository;

    public BookingService(BookingRepository bookingRepository,
                          TripRepository tripRepository,
                          UserRepository userRepository) {
        this.bookingRepository = bookingRepository;
        this.tripRepository = tripRepository;
        this.userRepository = userRepository;
    }

    @Transactional
    public BookingResponse createBooking(BookingRequest request, UUID passengerId) {
        try {
            Trip trip = tripRepository.findById(request.tripId())
                    .orElseThrow(() -> ApiException.notFound("Trip not found"));

            User passenger = userRepository.findById(passengerId)
                    .orElseThrow(() -> ApiException.notFound("User not found"));

            if (trip.getDriver().getId().equals(passengerId)) {
                throw ApiException.badRequest("You cannot book seats on your own trip");
            }

            if (trip.getStatus() != TripStatus.SCHEDULED) {
                throw ApiException.badRequest("This trip is no longer accepting bookings");
            }

            if (bookingRepository.existsByTripIdAndPassengerIdAndStatus(
                    trip.getId(), passengerId, BookingStatus.CONFIRMED)) {
                throw ApiException.conflict("You already have an active booking for this trip");
            }

            if (trip.getAvailableSeats() < request.seats()) {
                throw ApiException.conflict("Only " + trip.getAvailableSeats() + " seat(s) remaining");
            }

            trip.setAvailableSeats(trip.getAvailableSeats() - request.seats());
            tripRepository.save(trip);

            Booking booking = new Booking();
            booking.setTrip(trip);
            booking.setPassenger(passenger);
            booking.setSeatsBooked(request.seats());
            booking.setTotalFare(trip.getBaseFare().multiply(BigDecimal.valueOf(request.seats())));
            booking.setStatus(BookingStatus.CONFIRMED);

            return BookingResponse.from(bookingRepository.save(booking));
        } catch (OptimisticLockException | ObjectOptimisticLockingFailureException ex) {
            throw ApiException.conflict("Seats were just booked by someone else. Please try again.");
        }
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getMyBookings(UUID passengerId) {
        return bookingRepository.findByPassengerIdOrderByBookedAtDesc(passengerId)
                .stream()
                .map(BookingResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BookingResponse> getTripBookings(UUID tripId, UUID driverId) {
        Trip trip = tripRepository.findById(tripId)
                .orElseThrow(() -> ApiException.notFound("Trip not found"));

        if (!trip.getDriver().getId().equals(driverId)) {
            throw ApiException.forbidden("You can only view bookings for your own trips");
        }

        return bookingRepository.findByTripIdOrderByBookedAtDesc(tripId)
                .stream()
                .map(BookingResponse::from)
                .toList();
    }

    @Transactional
    public BookingResponse cancelBooking(UUID bookingId, UUID userId) {
        Booking booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> ApiException.notFound("Booking not found"));

        boolean isPassenger = booking.getPassenger().getId().equals(userId);
        boolean isDriver = booking.getTrip().getDriver().getId().equals(userId);

        if (!isPassenger && !isDriver) {
            throw ApiException.forbidden("Not authorized to cancel this booking");
        }

        if (booking.getStatus() != BookingStatus.CONFIRMED) {
            throw ApiException.badRequest("Only confirmed bookings can be cancelled");
        }

        Trip trip = booking.getTrip();
        trip.setAvailableSeats(trip.getAvailableSeats() + booking.getSeatsBooked());
        tripRepository.save(trip);

        booking.setStatus(BookingStatus.CANCELLED);
        return BookingResponse.from(bookingRepository.save(booking));
    }
}
