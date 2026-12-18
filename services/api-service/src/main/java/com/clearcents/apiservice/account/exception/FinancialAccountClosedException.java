package com.clearcents.apiservice.account.exception;

public class FinancialAccountClosedException extends RuntimeException {

    public FinancialAccountClosedException() {
        super("Closed financial accounts cannot be modified");
    }
}