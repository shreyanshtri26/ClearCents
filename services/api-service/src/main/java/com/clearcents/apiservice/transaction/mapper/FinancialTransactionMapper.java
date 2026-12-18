package com.clearcents.apiservice.transaction.mapper;

import com.clearcents.apiservice.category.entity.Category;
import com.clearcents.apiservice.transaction.dto.FinancialTransactionResponse;
import com.clearcents.apiservice.transaction.entity.FinancialTransaction;
import org.springframework.stereotype.Component;

@Component
public class FinancialTransactionMapper {

    public FinancialTransactionResponse toResponse(FinancialTransaction transaction) {
        Category category = transaction.getCategory();

        Long categoryId = category == null ? null : category.getId();
        String categoryName = category == null ? null : category.getName();

        return new FinancialTransactionResponse(
                transaction.getId(),
                transaction.getAccount().getId(),
                transaction.getAccount().getName(),
                categoryId,
                categoryName,
                transaction.getTransactionType(),
                transaction.getAmount(),
                transaction.getMerchant(),
                transaction.getDescription(),
                transaction.getTransactionDate(),
                transaction.getProcessingStatus(),
                transaction.getSource(),
                transaction.isManualCategoryOverride(),
                transaction.getVersion(),
                transaction.getCreatedAt(),
                transaction.getUpdatedAt()
        );
    }
}