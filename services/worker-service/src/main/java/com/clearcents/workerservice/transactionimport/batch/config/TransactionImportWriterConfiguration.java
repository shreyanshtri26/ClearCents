package com.clearcents.workerservice.transactionimport.batch.config;

import com.clearcents.workerservice.account.repository.FinancialAccountRepository;
import com.clearcents.workerservice.budget.service.BudgetEvaluationService;
import com.clearcents.workerservice.notification.service.NotificationService;
import com.clearcents.workerservice.transaction.repository.FinancialTransactionRepository;
import com.clearcents.workerservice.transactionimport.batch.writer.TransactionImportItemWriter;
import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class TransactionImportWriterConfiguration {

    private final FinancialAccountRepository financialAccountRepository;
    private final FinancialTransactionRepository financialTransactionRepository;
    private final BudgetEvaluationService budgetEvaluationService;
    private final NotificationService notificationService;

    public TransactionImportWriterConfiguration(FinancialAccountRepository financialAccountRepository,
                                                FinancialTransactionRepository financialTransactionRepository,
                                                BudgetEvaluationService budgetEvaluationService,
                                                NotificationService notificationService) {
        this.financialAccountRepository = financialAccountRepository;
        this.financialTransactionRepository = financialTransactionRepository;
        this.budgetEvaluationService = budgetEvaluationService;
        this.notificationService = notificationService;
    }

    @Bean
    @StepScope
    public TransactionImportItemWriter transactionImportItemWriter(
            @Value("#{jobParameters['importId']}") Long importId,
            @Value("#{jobParameters['accountId']}") Long accountId,
            @Value("#{jobParameters['userId']}") Long userId) {
        return new TransactionImportItemWriter(
                financialAccountRepository,
                financialTransactionRepository,
                budgetEvaluationService,
                notificationService,
                importId,
                accountId,
                userId);
    }
}