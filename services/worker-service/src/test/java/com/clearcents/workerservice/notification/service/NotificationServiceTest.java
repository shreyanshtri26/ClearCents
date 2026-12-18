package com.clearcents.workerservice.notification.service;

import com.clearcents.workerservice.budget.model.BudgetEvaluationResult;
import com.clearcents.workerservice.budget.model.BudgetStatus;
import com.clearcents.workerservice.category.entity.Category;
import com.clearcents.workerservice.category.repository.CategoryRepository;
import com.clearcents.workerservice.notification.repository.NotificationRepository;
import com.clearcents.workerservice.user.entity.ClearCentsUser;
import com.clearcents.workerservice.user.repository.ClearCentsUserRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class NotificationServiceTest {

    @Mock
    private NotificationRepository notificationRepository;

    @Mock
    private CategoryRepository categoryRepository;

    @Mock
    private ClearCentsUserRepository userRepository;

    @Mock
    private Category category;

    @Mock
    private ClearCentsUser user;

    @InjectMocks
    private NotificationService notificationService;

    @Test
    void createIfRequired_whenBudgetIsOnTrack_doesNotCreateNotification() {
        BudgetEvaluationResult evaluation = createEvaluation(
                new BigDecimal("40.00"),
                new BigDecimal("40.00"),
                BudgetStatus.ON_TRACK
        );

        boolean created = notificationService.createIfRequired(
                25L,
                4L,
                88L,
                LocalDate.of(2026, 8, 8),
                evaluation
        );

        assertThat(created).isFalse();

        verifyNoInteractions(userRepository, categoryRepository, notificationRepository);
    }

    @Test
    void createIfRequired_whenBudgetIsWarning_createsHistoricalWarning() {
        BudgetEvaluationResult evaluation = createEvaluation(
                new BigDecimal("80.00"),
                new BigDecimal("80.00"),
                BudgetStatus.WARNING
        );

        when(userRepository.findById(25L)).thenReturn(Optional.of(user));
        when(user.getCurrency()).thenReturn("EUR");
        when(categoryRepository.findById(4L)).thenReturn(Optional.of(category));
        when(category.getName()).thenReturn("Groceries");

        when(notificationRepository.insertIfAbsent(
                25L,
                10L,
                4L,
                88L,
                LocalDate.of(2026, 8, 1),
                "WARNING",
                new BigDecimal("100.00"),
                new BigDecimal("80.00"),
                "EUR",
                "Groceries spending reached the warning level for August 2026, with 80.00 EUR spent against a 100.00 EUR budget."
        )).thenReturn(1);

        boolean created = notificationService.createIfRequired(
                25L,
                4L,
                88L,
                LocalDate.of(2026, 8, 8),
                evaluation
        );

        assertThat(created).isTrue();

        verify(userRepository).findById(25L);
        verify(categoryRepository).findById(4L);
        verify(notificationRepository).insertIfAbsent(
                25L,
                10L,
                4L,
                88L,
                LocalDate.of(2026, 8, 1),
                "WARNING",
                new BigDecimal("100.00"),
                new BigDecimal("80.00"),
                "EUR",
                "Groceries spending reached the warning level for August 2026, with 80.00 EUR spent against a 100.00 EUR budget."
        );
    }

    @Test
    void createIfRequired_whenBudgetIsExceeded_createsHistoricalExceededNotification() {
        BudgetEvaluationResult evaluation = createEvaluation(
                new BigDecimal("120.00"),
                new BigDecimal("120.00"),
                BudgetStatus.EXCEEDED
        );

        when(userRepository.findById(25L)).thenReturn(Optional.of(user));
        when(user.getCurrency()).thenReturn("GBP");
        when(categoryRepository.findById(4L)).thenReturn(Optional.of(category));
        when(category.getName()).thenReturn("Groceries");

        when(notificationRepository.insertIfAbsent(
                25L,
                10L,
                4L,
                88L,
                LocalDate.of(2026, 8, 1),
                "EXCEEDED",
                new BigDecimal("100.00"),
                new BigDecimal("120.00"),
                "GBP",
                "Groceries spending reached its budget limit for August 2026, with 120.00 GBP spent against a 100.00 GBP budget."
        )).thenReturn(1);

        boolean created = notificationService.createIfRequired(
                25L,
                4L,
                88L,
                LocalDate.of(2026, 8, 8),
                evaluation
        );

        assertThat(created).isTrue();

        verify(notificationRepository).insertIfAbsent(
                25L,
                10L,
                4L,
                88L,
                LocalDate.of(2026, 8, 1),
                "EXCEEDED",
                new BigDecimal("100.00"),
                new BigDecimal("120.00"),
                "GBP",
                "Groceries spending reached its budget limit for August 2026, with 120.00 GBP spent against a 100.00 GBP budget."
        );
    }

    @Test
    void createIfRequired_whenThresholdNotificationAlreadyExists_returnsFalse() {
        BudgetEvaluationResult evaluation = createEvaluation(
                new BigDecimal("90.00"),
                new BigDecimal("90.00"),
                BudgetStatus.WARNING
        );

        when(userRepository.findById(25L)).thenReturn(Optional.of(user));
        when(user.getCurrency()).thenReturn("EUR");
        when(categoryRepository.findById(4L)).thenReturn(Optional.of(category));
        when(category.getName()).thenReturn("Groceries");

        when(notificationRepository.insertIfAbsent(
                25L,
                10L,
                4L,
                88L,
                LocalDate.of(2026, 8, 1),
                "WARNING",
                new BigDecimal("100.00"),
                new BigDecimal("90.00"),
                "EUR",
                "Groceries spending reached the warning level for August 2026, with 90.00 EUR spent against a 100.00 EUR budget."
        )).thenReturn(0);

        boolean created = notificationService.createIfRequired(
                25L,
                4L,
                88L,
                LocalDate.of(2026, 8, 8),
                evaluation
        );

        assertThat(created).isFalse();

        verify(notificationRepository).insertIfAbsent(
                25L,
                10L,
                4L,
                88L,
                LocalDate.of(2026, 8, 1),
                "WARNING",
                new BigDecimal("100.00"),
                new BigDecimal("90.00"),
                "EUR",
                "Groceries spending reached the warning level for August 2026, with 90.00 EUR spent against a 100.00 EUR budget."
        );
    }

    private BudgetEvaluationResult createEvaluation(BigDecimal spentAmount, BigDecimal usagePercentage,
                                                    BudgetStatus status) {
        return new BudgetEvaluationResult(
                10L,
                new BigDecimal("100.00"),
                spentAmount,
                usagePercentage,
                status
        );
    }
}