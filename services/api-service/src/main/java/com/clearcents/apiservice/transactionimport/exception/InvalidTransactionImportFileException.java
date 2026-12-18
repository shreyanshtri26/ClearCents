package com.clearcents.apiservice.transactionimport.exception;

public class InvalidTransactionImportFileException extends RuntimeException {

    public InvalidTransactionImportFileException(String message) {
        super(message);
    }
}