package com.callsync.crm.di

import android.content.Context
import androidx.room.Room
import androidx.work.WorkManager
import com.callsync.crm.data.local.CallSyncDatabase
import com.callsync.crm.data.local.SecurePreferences
import com.callsync.crm.data.remote.AuthInterceptor
import com.callsync.crm.data.remote.CallSyncApi
import com.google.gson.Gson
import com.google.gson.GsonBuilder
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {

    @Provides
    @Singleton
    fun provideGson(): Gson = GsonBuilder().create()

    @Provides
    @Singleton
    fun provideSecurePreferences(@ApplicationContext context: Context): SecurePreferences =
        SecurePreferences(context)

    @Provides
    @Singleton
    fun provideWorkManager(@ApplicationContext context: Context): WorkManager =
        WorkManager.getInstance(context)

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): CallSyncDatabase =
        Room.databaseBuilder(context, CallSyncDatabase::class.java, "callsync_crm.db")
            .fallbackToDestructiveMigration()
            .build()

    @Provides
    fun provideQueuedUploadDao(db: CallSyncDatabase) = db.queuedUploadDao()

    @Provides
    fun provideCallDao(db: CallSyncDatabase) = db.callDao()

    @Provides
    fun provideLeadDao(db: CallSyncDatabase) = db.leadDao()

    @Provides
    fun provideQuoteDao(db: CallSyncDatabase) = db.quoteDao()

    @Provides
    fun provideTaskDao(db: CallSyncDatabase) = db.taskDao()

    @Provides
    @Singleton
    fun provideOkHttpClient(
        authInterceptor: AuthInterceptor
    ): OkHttpClient {
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }
        return OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .addInterceptor(logging)
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(60, TimeUnit.SECONDS)
            .writeTimeout(90, TimeUnit.SECONDS)
            .build()
    }

    @Provides
    @Singleton
    fun provideRetrofit(
        okHttpClient: OkHttpClient,
        gson: Gson,
        prefs: SecurePreferences
    ): Retrofit {
        val normalizedUrl = prefs.getServerUrl().let {
            if (it.endsWith("/")) it else "$it/"
        }
        return Retrofit.Builder()
            .baseUrl(normalizedUrl)
            .client(okHttpClient)
            .addConverterFactory(GsonConverterFactory.create(gson))
            .build()
    }

    @Provides
    @Singleton
    fun provideCallSyncApi(retrofit: Retrofit): CallSyncApi =
        retrofit.create(CallSyncApi::class.java)
}
